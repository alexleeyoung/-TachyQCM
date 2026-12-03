import { describe, expect, it, vi } from "vitest";

import { accessibleFacultyYearIds, type AccessInput, type AccessYear } from "@/lib/faculty/access";

// getAccessibleFacultyYearIds must ignore a renewal period that hasn't started yet
const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique }, facultyYear: { findMany: vi.fn(async () => []) } },
}));

const { getAccessibleFacultyYearIds } = await import("@/server/access");

const year = (id: string, facultyId: string, over: Partial<AccessYear> = {}): AccessYear => ({
  id,
  facultyId,
  isActive: true,
  unlocksAllYears: false,
  ...over,
});

const ALGER = [year("alg-3a", "alg"), year("alg-4a", "alg"), year("alg-5a", "alg", { isActive: false }), year("alg-res", "alg", { unlocksAllYears: true })];
const ORAN_3A = year("ora-3a", "ora");
const ORAN_RES = year("ora-res", "ora", { unlocksAllYears: true });

const input = (over: Partial<AccessInput>): AccessInput => ({
  role: "USER",
  facultyId: "alg",
  staffFacultyIds: [],
  subscribedYears: [],
  facultyYears: ALGER,
  ...over,
});

describe("getAccessibleFacultyYearIds", () => {
  it("only counts subscriptions of this faculty that have started and not expired", async () => {
    findUnique.mockResolvedValue({
      role: "USER",
      staffFaculties: [],
      subscriptions: [{ facultyYear: { id: "alg-3a", facultyId: "alg", isActive: true, studyYear: { unlocksAllYears: false } } }],
    });
    expect(await getAccessibleFacultyYearIds("u1", "alg")).toEqual(["alg-3a"]);

    const where = findUnique.mock.calls[0][0].select.subscriptions.where;
    expect(where.startsAt.lte).toBeInstanceOf(Date);
    expect(where.expiresAt.gt).toBeInstanceOf(Date);
    expect(where.facultyYear).toEqual({ facultyId: "alg" });
  });
});

describe("accessibleFacultyYearIds (F3)", () => {
  it("a student opens the years they subscribed to, even hidden ones", () => {
    expect(accessibleFacultyYearIds(input({ subscribedYears: [ALGER[0], ALGER[2]] }))).toEqual(["alg-3a", "alg-5a"]);
  });

  it("a Résidanat subscription opens every active year of its own faculty", () => {
    expect(accessibleFacultyYearIds(input({ subscribedYears: [ALGER[3]] })).sort()).toEqual(["alg-3a", "alg-4a", "alg-res"]);
  });

  it("subscriptions of another faculty open nothing here", () => {
    expect(accessibleFacultyYearIds(input({ subscribedYears: [ORAN_3A, ORAN_RES] }))).toEqual([]);
  });

  it("admins open every active year", () => {
    expect(accessibleFacultyYearIds(input({ role: "ADMIN" })).sort()).toEqual(["alg-3a", "alg-4a", "alg-res"]);
  });

  it("sub admins open the active years of their assigned faculties only", () => {
    expect(accessibleFacultyYearIds(input({ role: "SUB_ADMIN", staffFacultyIds: ["alg"] }))).toHaveLength(3);
    expect(accessibleFacultyYearIds(input({ role: "SUB_ADMIN", staffFacultyIds: ["ora"] }))).toEqual([]);
  });
});
