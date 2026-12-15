import { describe, expect, it, vi } from "vitest";

import { newExamsBanner, shouldTouchVisit, VISIT_TOUCH_INTERVAL_MS, type NewExamCandidate } from "@/lib/faculty/new-exams";
import { launchPriceLabel } from "@/lib/faculty/price";
import { codePrefix, normalizeCode, pastedCode, redeemCodeSchema } from "@/lib/subscriptions/codes";
import { findYearSubscription, resolveYear } from "@/lib/years";
import type { ShellSubscription, ShellYear } from "@/types/dashboard";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

// ------------------------------------------------------------
// Years of one faculty
// ------------------------------------------------------------

// Alger's years as the shell gives them: ids are FacultyYear ids, slugs are level slugs
const ALGER_YEARS: ShellYear[] = [
  { id: "alg-3a", slug: "3a", name: "3ème année", visitFrom: null },
  { id: "alg-res", slug: "residanat", name: "Résidanat", visitFrom: null },
];

function sub(facultyYearId: string, unlocksAllYears = false): ShellSubscription {
  return { id: `s-${facultyYearId}`, facultyYearId, unlocksAllYears, yearName: "", expiresAt: "2027-06-01T00:00:00.000Z", daysLeft: 100, via: "direct", fromLabel: null, fromFacultySlug: null, fromLevelSlug: null };
}

describe("resolveYear within a faculty", () => {
  it("finds the level slug among this faculty's years", () => {
    expect(resolveYear(ALGER_YEARS, "residanat")?.id).toBe("alg-res");
  });

  it("falls back to the first year for a level this faculty doesn't open", () => {
    // ?year=5a from another faculty's link: not one of Alger's accessible years
    expect(resolveYear(ALGER_YEARS, "5a")?.id).toBe("alg-3a");
    expect(resolveYear([], "3a")).toBeUndefined();
  });
});

describe("findYearSubscription", () => {
  it("prefers the year's own subscription", () => {
    expect(findYearSubscription([sub("alg-res", true), sub("alg-3a")], "alg-3a")?.facultyYearId).toBe("alg-3a");
  });

  it("falls back to a Résidanat of the same faculty", () => {
    expect(findYearSubscription([sub("alg-res", true)], "alg-3a")?.facultyYearId).toBe("alg-res");
  });

  it("never uses a Résidanat of another faculty", () => {
    // The shell only holds this faculty's subscriptions: Oran's Résidanat never reaches Alger's list
    const algerSubscriptions: ShellSubscription[] = [];
    expect(findYearSubscription(algerSubscriptions, "alg-3a")).toBeUndefined();
  });
});

// ------------------------------------------------------------
// "Nouveau à Alger" banner
// ------------------------------------------------------------

describe("newExamsBanner", () => {
  const lastSeen = new Date("2026-12-01T10:00:00Z");
  const exam = (overrides: Partial<NewExamCandidate>): NewExamCandidate => ({
    facultyYearId: "alg-3a",
    yearSlug: "3a",
    moduleName: "Cardiologie",
    examYear: 2025,
    period: "P1",
    publishedAt: new Date("2026-12-02T10:00:00Z"),
    ...overrides,
  });

  it("shows nothing on a first visit", () => {
    expect(newExamsBanner([exam({})], ["alg-3a"], null)).toBeNull();
  });

  it("counts exams published since the last visit, newest first, two labels", () => {
    const banner = newExamsBanner(
      [
        exam({ moduleName: "Pneumologie", period: "P2", publishedAt: new Date("2026-12-02T09:00:00Z") }),
        exam({ moduleName: "Cardiologie", period: "P1", publishedAt: new Date("2026-12-03T09:00:00Z") }),
        exam({ moduleName: "Néphrologie", period: "RATTRAPAGE", publishedAt: new Date("2026-12-01T12:00:00Z") }),
        exam({ moduleName: "Ancien", publishedAt: new Date("2026-11-30T12:00:00Z") }),
      ],
      ["alg-3a"],
      lastSeen,
    );
    expect(banner).toEqual({ count: 3, labels: ["Cardiologie 2025 · P1", "Pneumologie 2025 · P2"], yearSlug: "3a" });
  });

  it("ignores exams of a year the student can't open", () => {
    const banner = newExamsBanner([exam({ facultyYearId: "alg-5a", yearSlug: "5a" })], ["alg-3a"], lastSeen);
    expect(banner).toBeNull();
  });

  it("moves the visit forward at most once an hour", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(shouldTouchVisit(null, now)).toBe(true);
    expect(shouldTouchVisit(new Date(now.getTime() - VISIT_TOUCH_INTERVAL_MS + 1000), now)).toBe(false);
    expect(shouldTouchVisit(new Date(now.getTime() - VISIT_TOUCH_INTERVAL_MS), now)).toBe(true);
  });
});

// ------------------------------------------------------------
// Launch price labels
// ------------------------------------------------------------

describe("launchPriceLabel", () => {
  // Ends at midnight in Algiers on 1 February: the last day is 31 January
  const end = new Date("2027-01-31T23:00:00Z");

  it("gives the last day while more than a week is left", () => {
    expect(launchPriceLabel(end, new Date("2026-12-04T10:00:00Z"))).toBe("jusqu'au 31 janvier");
  });

  it("counts down in the last 7 days", () => {
    expect(launchPriceLabel(end, new Date(end.getTime() - 7 * 86_400_000))).toBe("plus que 7 jours");
    expect(launchPriceLabel(end, new Date(end.getTime() - 3 * 86_400_000))).toBe("plus que 3 jours");
    expect(launchPriceLabel(end, new Date(end.getTime() - 2 * 3_600_000))).toBe("plus que 1 jour");
  });
});

// ------------------------------------------------------------
// Code input
// ------------------------------------------------------------

describe("code input", () => {
  it("starts with TQ and this faculty's code", () => {
    expect(codePrefix("ALG")).toBe("TQALG");
  });

  it("recognises a whole pasted code in either format", () => {
    expect(pastedCode(" tq-ora-7k2p-9xwd ")).toEqual({ format: "new", value: "TQORA7K2P9XWD" });
    expect(pastedCode("TQ 7K2P 9XWD")).toEqual({ format: "old", value: "TQ7K2P9XWD" });
    expect(pastedCode("7K2P")).toBeNull();
    // 13 characters whose faculty group isn't 3 letters: not a new code
    expect(pastedCode("TQ1237K2P9XWD")).toBeNull();
  });

  it("normalizes the slots' value of both formats", () => {
    expect(normalizeCode("TQORA7K2P9XWD")).toBe("TQ-ORA-7K2P-9XWD");
    expect(normalizeCode("TQ7K2P9XWD")).toBe("TQ-7K2P-9XWD");
    expect(redeemCodeSchema.safeParse({ code: "TQORA7K2P9XWD" }).success).toBe(true);
    expect(redeemCodeSchema.safeParse({ code: "TQ7K2P9XWD" }).success).toBe(true);
  });
});

// ------------------------------------------------------------
// Cache tags
// ------------------------------------------------------------

describe("structureTag", () => {
  it("is one tag per faculty", async () => {
    const { structureTag } = await import("@/server/structure");
    expect(structureTag("fac_alger")).toBe("structure:fac_alger");
    expect(structureTag("fac_oran")).not.toBe(structureTag("fac_alger"));
  });
});
