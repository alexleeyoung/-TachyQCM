import { afterEach, describe, expect, it, vi } from "vitest";

import { parseCardLevels, shapeFacultyCards } from "@/lib/admin/faculty-cards";
import { levelShort } from "@/lib/faculty/labels";
import {
  adminFacultyPath,
  adminFacultySlugOfPath,
  adminSwitchTarget,
  legacyAdminRedirect,
  readAdminFacultyCookie,
} from "@/lib/faculty/paths";
import { promoDayOf, promoEndFromDay } from "@/lib/faculty/price";
import { facultiesTabFromParams } from "@/lib/admin/structure-tabs";
import { facultyYearFieldsSchema } from "@/lib/validations/admin/structure";
import type { FacultyCardRow } from "@/types/admin-faculties";

describe("admin faculty paths", () => {
  it("builds per-faculty admin paths", () => {
    expect(adminFacultyPath("oran")).toBe("/admin/oran");
    expect(adminFacultyPath("oran", "/exams")).toBe("/admin/oran/exams");
    expect(adminFacultyPath("oran", "exams/x1/preview")).toBe("/admin/oran/exams/x1/preview");
  });

  it("reads the faculty of an admin path, never a global page", () => {
    expect(adminFacultySlugOfPath("/admin/oran/exams")).toBe("oran");
    expect(adminFacultySlugOfPath("/admin/oran")).toBe("oran");
    expect(adminFacultySlugOfPath("/admin")).toBeNull();
    expect(adminFacultySlugOfPath("/admin/payments")).toBeNull();
    expect(adminFacultySlugOfPath("/admin/faculties")).toBeNull();
    expect(adminFacultySlugOfPath("/oran/dashboard")).toBeNull();
  });

  it("redirects old structure / exam URLs, keeping the query without ?source=", () => {
    expect(legacyAdminRedirect("/admin/structure", "tab=modules&year=3a", "alger")).toBe(
      "/admin/alger/structure?tab=modules&year=3a",
    );
    expect(legacyAdminRedirect("/admin/exams", "source=s1&module=m1", "oran")).toBe("/admin/oran/exams?module=m1");
    expect(legacyAdminRedirect("/admin/exams/x1/preview", "", "oran")).toBe("/admin/oran/exams/x1/preview");
    expect(legacyAdminRedirect("/admin/payments", "", "oran")).toBeNull();
    expect(legacyAdminRedirect("/admin/oran/exams", "", "oran")).toBeNull();
  });

  it("opens the right admin page from a student page", () => {
    // Last admin page in the same faculty wins
    expect(adminSwitchTarget("/admin/oran/exams?view=coverage", "alger", "oran")).toBe("/admin/oran/exams?view=coverage");
    // Last admin faculty is this one: its home
    expect(adminSwitchTarget("/admin/alger/exams", "oran", "oran")).toBe("/admin/oran");
    // Otherwise the faculty cards
    expect(adminSwitchTarget("/admin/alger/exams", "alger", "oran")).toBe("/admin");
    expect(adminSwitchTarget(undefined, undefined, "oran")).toBe("/admin");
  });

  it("reads the admin faculty cookie", () => {
    expect(readAdminFacultyCookie("a=1; tq_admin_faculty=oran; tq_faculty=alger")).toBe("oran");
    expect(readAdminFacultyCookie("tq_faculty=alger")).toBeUndefined();
  });

  it("reads the /admin/faculties tab", () => {
    expect(facultiesTabFromParams({ tab: "levels" })).toBe("levels");
    expect(facultiesTabFromParams({ tab: "x" })).toBe("faculties");
    expect(facultiesTabFromParams({})).toBe("faculties");
  });

  it("gives short level labels", () => {
    expect(levelShort({ slug: "3a", name: "3ème année" })).toBe("3A");
    expect(levelShort({ slug: "residanat", name: "Résidanat" })).toBe("Résidanat");
  });
});

const level = (slug: string, name: string, isActive = true, unlocksAllYears = false) => ({ slug, name, isActive, unlocksAllYears });

function row(over: Partial<FacultyCardRow>): FacultyCardRow {
  return {
    id: "f",
    slug: "f",
    name: "F",
    fullName: "Faculté F",
    code: "FFF",
    color: "red",
    emblemKey: null,
    isActive: true,
    sortOrder: 0,
    levels: [],
    published: 0,
    drafts: 0,
    activeSubscribers: 0,
    pendingReceipts: 0,
    interested: 0,
    openReports: 0,
    wrongAnswerReports: 0,
    ...over,
  };
}

describe("faculty cards", () => {
  it("parses the levels column whether the driver gives JSON text or an array", () => {
    expect(parseCardLevels('[{"slug":"3a","name":"3ème année","isActive":true,"unlocksAllYears":false}]')).toHaveLength(1);
    expect(parseCardLevels([level("3a", "3ème année")])).toHaveLength(1);
    expect(parseCardLevels(null)).toEqual([]);
    expect(parseCardLevels("not json")).toEqual([]);
  });

  it("sorts by order then name, summarises open levels and counts hidden ones", () => {
    const { cards, pendingReceipts } = shapeFacultyCards([
      row({
        id: "o",
        slug: "oran",
        name: "Oran",
        sortOrder: 2,
        levels: [level("3a", "3ème année"), level("4a", "4ème année", false), level("residanat", "Résidanat", true, true)],
        pendingReceipts: 2,
        interested: 9,
      }),
      row({
        id: "a",
        slug: "alger",
        name: "Alger",
        sortOrder: 1,
        levels: ["1a", "2a", "3a", "4a", "5a", "6a"].map((s) => level(s, `${s[0]}e année`)),
        pendingReceipts: 3,
        published: "120" as unknown as number,
      }),
      row({ id: "c", slug: "constantine", name: "Constantine", sortOrder: 2, levels: [level("3a", "3ème année", false)], interested: 4 }),
    ]);

    expect(cards.map((c) => c.slug)).toEqual(["alger", "constantine", "oran"]);
    expect(cards[0]).toMatchObject({ levelsLabel: "1A → 6A", hiddenLevels: 0, published: 120, interested: null });
    expect(cards[2]).toMatchObject({ levelsLabel: "3A + Résidanat", hiddenLevels: 1, interested: null });
    // No level open to students: interested people are shown
    expect(cards[1]).toMatchObject({ levelsLabel: "", hiddenLevels: 1, interested: 4 });
    expect(pendingReceipts).toBe(5);
  });
});

describe("launch price", () => {
  afterEach(() => vi.useRealTimers());

  const base = { priceDzd: 6000, isActive: true, launch: true };

  it("stores the first instant after the last day, in Algiers time", () => {
    expect(promoEndFromDay("2027-01-31").toISOString()).toBe("2027-01-31T23:00:00.000Z");
    expect(promoDayOf(new Date("2027-01-31T23:00:00.000Z"))).toBe("2027-01-31");
  });

  it("accepts a launch price below the price ending in the future", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
    expect(facultyYearFieldsSchema.parse({ ...base, promoPriceDzd: "4500", promoEndDay: "2027-01-31" })).toEqual({
      priceDzd: 6000,
      isActive: true,
      promoPriceDzd: 4500,
      promoEndsAt: new Date("2027-01-31T23:00:00.000Z"),
    });
  });

  it("refuses a launch price equal to or above the price", () => {
    const result = facultyYearFieldsSchema.safeParse({ ...base, promoPriceDzd: 6000, promoEndDay: "2099-01-31" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ["promoPriceDzd"], message: "Le prix de lancement doit être inférieur au prix." });
  });

  it("refuses an end day in the past (today counts as still running)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
    expect(facultyYearFieldsSchema.safeParse({ ...base, promoPriceDzd: 4500, promoEndDay: "2026-12-03" }).success).toBe(false);
    expect(facultyYearFieldsSchema.safeParse({ ...base, promoPriceDzd: 4500, promoEndDay: "2026-12-04" }).success).toBe(true);
  });

  it("needs both the price and the day when switched on", () => {
    expect(facultyYearFieldsSchema.safeParse({ ...base, promoEndDay: "2099-01-31" }).success).toBe(false);
    expect(facultyYearFieldsSchema.safeParse({ ...base, promoPriceDzd: 4500 }).success).toBe(false);
  });

  it("clears both when switched off", () => {
    expect(facultyYearFieldsSchema.parse({ ...base, launch: false, promoPriceDzd: 4500, promoEndDay: "2099-01-31" })).toMatchObject({
      promoPriceDzd: null,
      promoEndsAt: null,
    });
  });
});
