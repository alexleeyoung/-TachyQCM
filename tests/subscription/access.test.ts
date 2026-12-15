import { describe, expect, it, vi } from "vitest";

import {
  accessibleFacultyYearIds,
  facultyAccess,
  isVisitOnly,
  type AccessInput,
  type AccessYear,
} from "@/lib/faculty/access";

// getAccessibleFacultyYearIds must ignore a renewal period that hasn't started yet
const findUnique = vi.hoisted(() => vi.fn());
const facultyFindUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique }, faculty: { findUnique: facultyFindUnique } },
}));

const { getAccessibleFacultyYearIds } = await import("@/server/access");

const year = (id: string, facultyId: string, studyYearId: string, over: Partial<AccessYear> = {}): AccessYear => ({
  id,
  facultyId,
  studyYearId,
  isActive: true,
  unlocksAllYears: false,
  ...over,
});

const ALGER = [
  year("alg-3a", "alg", "3a"),
  year("alg-4a", "alg", "4a"),
  year("alg-5a", "alg", "5a", { isActive: false }),
  year("alg-res", "alg", "res", { unlocksAllYears: true }),
];
const ORAN = [
  year("ora-3a", "ora", "3a"),
  year("ora-4a", "ora", "4a", { isActive: false }),
  year("ora-5a", "ora", "5a"),
  year("ora-res", "ora", "res", { unlocksAllYears: true }),
];
const [ALG_3A, ALG_4A, ALG_5A, ALG_RES] = ALGER;
const [ORA_3A, ORA_4A, ORA_5A, ORA_RES] = ORAN;

const input = (over: Partial<AccessInput>): AccessInput => ({
  role: "USER",
  facultyId: "alg",
  facultyActive: true,
  staffFacultyIds: [],
  subscribedYears: [],
  facultyYears: ALGER,
  ...over,
});
const oran = (over: Partial<AccessInput>) => input({ facultyId: "ora", facultyYears: ORAN, ...over });
const ids = (i: AccessInput) => accessibleFacultyYearIds(i).sort();

describe("getAccessibleFacultyYearIds", () => {
  it("counts running subscriptions of every faculty and gives the same level here", async () => {
    const dbYear = (y: AccessYear) => ({ ...y, studyYear: { unlocksAllYears: y.unlocksAllYears } });
    findUnique.mockResolvedValue({ role: "USER", staffFaculties: [], subscriptions: [{ facultyYear: dbYear(ALG_3A) }] });
    facultyFindUnique.mockResolvedValue({ isActive: true, years: ORAN.map(dbYear) });

    expect(await getAccessibleFacultyYearIds("u1", "ora")).toEqual(["ora-3a"]);

    const where = findUnique.mock.calls[0][0].select.subscriptions.where;
    expect(where.startsAt.lte).toBeInstanceOf(Date);
    expect(where.expiresAt.gt).toBeInstanceOf(Date);
    expect(where.facultyYear).toBeUndefined();
  });

  it("an unknown faculty opens nothing", async () => {
    findUnique.mockResolvedValue({ role: "ADMIN", staffFaculties: [], subscriptions: [] });
    facultyFindUnique.mockResolvedValue(null);
    expect(await getAccessibleFacultyYearIds("u2", "nope")).toEqual([]);
  });
});

describe("accessibleFacultyYearIds (F3)", () => {
  it("a student opens the years they subscribed to, even hidden ones", () => {
    expect(ids(input({ subscribedYears: [ALG_3A, ALG_5A] }))).toEqual(["alg-3a", "alg-5a"]);
  });

  it("a Résidanat subscription opens every active year of its own faculty", () => {
    expect(ids(input({ subscribedYears: [ALG_RES] }))).toEqual(["alg-3a", "alg-4a", "alg-res"]);
  });

  it("admins open every active year", () => {
    expect(ids(input({ role: "ADMIN" }))).toEqual(["alg-3a", "alg-4a", "alg-res"]);
  });

  it("sub admins open the active years of their assigned faculties only", () => {
    expect(ids(input({ role: "SUB_ADMIN", staffFacultyIds: ["alg"] }))).toHaveLength(3);
    expect(ids(input({ role: "SUB_ADMIN", staffFacultyIds: ["ora"] }))).toEqual([]);
  });
});

describe("visits (cross-faculty part 1)", () => {
  it("3A Alger opens Oran 3A, not Oran's other levels", () => {
    expect(ids(oran({ subscribedYears: [ALG_3A] }))).toEqual(["ora-3a"]);
  });

  it("no visit to a hidden year or a hidden faculty (V3)", () => {
    expect(ids(oran({ subscribedYears: [ALG_4A] }))).toEqual([]);
    expect(ids(oran({ subscribedYears: [ALG_3A], facultyActive: false }))).toEqual([]);
  });

  it("a hidden year bought at home still gives visits elsewhere", () => {
    expect(ids(oran({ subscribedYears: [ALG_5A] }))).toEqual(["ora-5a"]);
  });

  it("Résidanat opens Résidanat elsewhere, its 6-year bonus stays home (V2)", () => {
    expect(ids(oran({ subscribedYears: [ALG_RES] }))).toEqual(["ora-res"]);
    expect(ids(input({ subscribedYears: [ORA_RES] }))).toEqual(["alg-res"]);
  });

  it("direct + visit in the same faculty", () => {
    const access = facultyAccess(oran({ subscribedYears: [ALG_3A, ORA_5A] }));
    expect(access).toEqual(
      expect.arrayContaining([
        { id: "ora-5a", via: "direct", fromFacultyYearIds: [] },
        { id: "ora-3a", via: "visit", fromFacultyYearIds: ["alg-3a"] },
      ]),
    );
    expect(access).toHaveLength(2);
  });

  it("the strongest reason wins", () => {
    // Direct beats visit
    expect(facultyAccess(oran({ subscribedYears: [ALG_3A, ORA_3A] }))).toEqual([
      { id: "ora-3a", via: "direct", fromFacultyYearIds: [] },
    ]);
    // Résidanat here beats a visit
    const res = facultyAccess(oran({ subscribedYears: [ORA_RES, ALG_3A] })).find((a) => a.id === "ora-3a");
    expect(res?.via).toBe("residanat");
    // Staff beats everything
    const staff = facultyAccess(oran({ role: "ADMIN", subscribedYears: [ALG_3A] })).find((a) => a.id === "ora-3a");
    expect(staff?.via).toBe("staff");
  });

  it("lists every faculty giving the visit", () => {
    const CST_3A = year("cst-3a", "cst", "3a");
    const access = facultyAccess(oran({ subscribedYears: [ALG_3A, CST_3A] }));
    expect(access).toEqual([{ id: "ora-3a", via: "visit", fromFacultyYearIds: ["alg-3a", "cst-3a"] }]);
    expect(isVisitOnly(access, "ora-3a")).toBe(true);
    expect(isVisitOnly(access, "ora-5a")).toBe(false);
  });

  it("subscriptions of another faculty open nothing when the level isn't open here", () => {
    expect(ids(input({ subscribedYears: [ORA_4A] }))).toEqual(["alg-4a"]);
    expect(ids(input({ subscribedYears: [year("x-6a", "x", "6a")] }))).toEqual([]);
  });
});
