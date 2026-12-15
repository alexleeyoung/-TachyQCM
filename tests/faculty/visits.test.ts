import { describe, expect, it } from "vitest";

import { homeFacultyOf } from "@/lib/faculty/access";
import { includedLabel, visitLabel, visitorLabel } from "@/lib/faculty/labels";
import {
  authorTag,
  buildVisitableFaculties,
  includedOffers,
  offerState,
  openElsewhere,
  otherFaculties,
  pickerVisitBadge,
  showsFacultySwitcher,
  switcherGroups,
  visitChip,
  visitSubscriptions,
  type VisitsInput,
  type VisitYear,
} from "@/lib/faculty/visits";

const NOW = new Date("2026-12-15T12:00:00Z");
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

function faculty(id: string, name: string, isActive = true) {
  return { id, slug: id, name, fullName: `Faculté de médecine ${name}`, code: name.slice(0, 3).toUpperCase(), color: "red", emblemKey: null, isActive };
}

// Picker order: Alger, Oran, Constantine (hidden)
const FACULTIES = [faculty("alger", "Alger"), faculty("oran", "Oran"), faculty("cst", "Constantine", false)];

function year(facultyId: string, level: "3a" | "4a" | "residanat", isActive = true): VisitYear {
  const names = { "3a": "3ème année", "4a": "4ème année", residanat: "Résidanat" };
  return {
    id: `${facultyId}-${level}`,
    facultyId,
    studyYearId: level,
    isActive,
    unlocksAllYears: level === "residanat",
    slug: level,
    name: names[level],
  };
}

const YEARS: VisitYear[] = [
  year("alger", "3a"),
  year("alger", "4a"),
  year("alger", "residanat"),
  year("oran", "3a"),
  year("oran", "residanat"),
  year("cst", "3a"),
];

function input(subs: { y: string; from?: number; to: number }[], principal: string | null = "alger"): VisitsInput {
  return {
    faculties: FACULTIES,
    years: YEARS,
    subscriptions: subs.map((s) => ({ facultyYearId: s.y, startsAt: at(s.from ?? -10), expiresAt: at(s.to) })),
    principalFacultyId: principal,
    now: NOW,
  };
}

describe("labels", () => {
  it("names the source and the included offer", () => {
    expect(visitLabel("Alger")).toBe("via Alger");
    expect(includedLabel("3ème année", "Alger")).toBe("Inclus avec ton abonnement 3ème année · Alger");
    expect(visitorLabel("Oran")).toBe("Visiteur · Oran");
  });
});

describe("homeFacultyOf", () => {
  it("is the faculty of the earliest subscription, expired or not", () => {
    expect(
      homeFacultyOf([
        { facultyId: "alger", createdAt: new Date("2026-03-01") },
        { facultyId: "oran", createdAt: new Date("2025-09-01") },
      ]),
    ).toBe("oran");
  });

  it("is null without any subscription", () => {
    expect(homeFacultyOf([])).toBeNull();
  });
});

describe("buildVisitableFaculties", () => {
  it("gives Alger 3A direct and Oran 3A by visit, hidden Constantine left out", () => {
    const list = buildVisitableFaculties(input([{ y: "alger-3a", to: 100 }]));
    expect(list.map((v) => v.faculty.id)).toEqual(["alger", "oran"]);
    const [alger, oran] = list;
    expect(alger).toMatchObject({ isHome: true, isPrincipal: true });
    expect(alger.levels.map((l) => [l.slug, l.via])).toEqual([["3a", "direct"]]);
    expect(oran).toMatchObject({ isHome: false, isPrincipal: false });
    expect(oran.levels[0]).toMatchObject({
      slug: "3a",
      via: "visit",
      fromLabel: "3A · Alger",
      fromFacultySlug: "alger",
      fromFacultyName: "Alger",
      fromLevelSlug: "3a",
      expiresAt: at(100).toISOString(),
    });
    // The faculty passed to the UI has no visibility flag
    expect(oran.faculty).not.toHaveProperty("isActive");
  });

  it("puts the principal faculty first, then other direct faculties, then visits (picker order inside)", () => {
    const list = buildVisitableFaculties(input([{ y: "alger-4a", to: 50 }, { y: "oran-3a", to: 50 }], "oran"));
    expect(list.map((v) => [v.faculty.id, v.isPrincipal, v.isHome])).toEqual([
      ["oran", true, true],
      ["alger", false, true],
    ]);
    // Oran 3A gives Alger 3A by visit, Alger 4A has no Oran counterpart
    expect(list[1].levels.map((l) => [l.slug, l.via])).toEqual([
      ["3a", "visit"],
      ["4a", "direct"],
    ]);
  });

  it("takes the latest expiry, future renewals included, and ignores periods not started", () => {
    const list = buildVisitableFaculties(
      input([
        { y: "alger-3a", to: 20 },
        { y: "alger-3a", from: 20, to: 385 },
      ]),
    );
    expect(list[0].levels[0].expiresAt).toBe(at(385).toISOString());
    expect(list[1].levels[0].expiresAt).toBe(at(385).toISOString());
    // Only a future period: nothing is open yet
    expect(buildVisitableFaculties(input([{ y: "alger-3a", from: 5, to: 370 }]))).toEqual([]);
  });

  it("keeps Résidanat's 6-year bonus in its own faculty", () => {
    const list = buildVisitableFaculties(input([{ y: "alger-residanat", to: 200 }]));
    const alger = list.find((v) => v.faculty.id === "alger")!;
    expect(alger.levels.map((l) => [l.slug, l.via])).toEqual([
      ["3a", "residanat"],
      ["4a", "residanat"],
      ["residanat", "direct"],
    ]);
    expect(alger.levels[0].expiresAt).toBe(at(200).toISOString());
    const oran = list.find((v) => v.faculty.id === "oran")!;
    expect(oran.levels.map((l) => [l.slug, l.via])).toEqual([["residanat", "visit"]]);
  });

  it("names the source lasting longest when two faculties give the same visit", () => {
    const extra = { ...input([]), faculties: [...FACULTIES, faculty("tlemcen", "Tlemcen")], years: [...YEARS, year("tlemcen", "3a")] };
    const list = buildVisitableFaculties({
      ...extra,
      subscriptions: [
        { facultyYearId: "alger-3a", startsAt: at(-5), expiresAt: at(30) },
        { facultyYearId: "tlemcen-3a", startsAt: at(-5), expiresAt: at(300) },
      ],
    });
    expect(list.find((v) => v.faculty.id === "oran")!.levels[0].fromFacultyName).toBe("Tlemcen");
  });

  it("gives no visit to a hidden year", () => {
    const years = YEARS.map((y) => (y.id === "oran-3a" ? { ...y, isActive: false } : y));
    const list = buildVisitableFaculties({ ...input([{ y: "alger-3a", to: 100 }]), years });
    expect(list.map((v) => v.faculty.id)).toEqual(["alger"]);
  });
});

describe("menus and chips", () => {
  const visits = buildVisitableFaculties(input([{ y: "alger-3a", to: 100 }]));

  it("groups the rows into Ma faculté and Visiter", () => {
    const { mine, visit } = switcherGroups(visits);
    expect(mine.map((r) => `${r.level.slug}·${r.faculty.id}`)).toEqual(["3a·alger"]);
    expect(visit.map((r) => `${r.level.slug}·${r.faculty.id}`)).toEqual(["3a·oran"]);
    expect(showsFacultySwitcher(visits)).toBe(true);
    expect(showsFacultySwitcher(visits.slice(0, 1))).toBe(false);
  });

  it("shows the visit chip only where every level is a visit", () => {
    expect(visitChip(visits, "oran")?.fromFacultyName).toBe("Alger");
    expect(visitChip(visits, "alger")).toBeNull();
    expect(visitChip(visits, "cst")).toBeNull();
  });

  it("lists where a level is open elsewhere", () => {
    expect(openElsewhere(visits, "cst")).toEqual([
      {
        levelName: "3ème année",
        faculties: [
          { slug: "alger", name: "Alger", levelSlug: "3a" },
          { slug: "oran", name: "Oran", levelSlug: "3a" },
        ],
      },
    ]);
  });

  it("badges a visited faculty on the picker", () => {
    expect(pickerVisitBadge(visits[1].levels)).toBe("Accès 3A");
  });

  it("builds the shell subscription of a visited year", () => {
    expect(visitSubscriptions(visits, "oran", NOW)).toEqual([
      {
        id: "visit:oran-3a",
        facultyYearId: "oran-3a",
        unlocksAllYears: false,
        yearName: "3ème année",
        expiresAt: at(100).toISOString(),
        daysLeft: 100,
        via: "visit",
        fromLabel: "3A · Alger",
        fromFacultySlug: "alger",
        fromLevelSlug: "3a",
      },
    ]);
    expect(visitSubscriptions(visits, "alger", NOW)).toEqual([]);
  });

  it("lists the other faculties, visits marked", () => {
    expect(otherFaculties(visits, "alger").map((f) => [f.slug, f.visiting, f.years.length])).toEqual([["oran", true, 1]]);
    expect(otherFaculties(visits, "oran").map((f) => [f.slug, f.visiting])).toEqual([["alger", false]]);
  });
});

describe("offers (V5)", () => {
  const visits = buildVisitableFaculties(input([{ y: "alger-3a", to: 100 }]));

  it("marks Oran 3A as included by Alger", () => {
    const included = includedOffers(visits, "oran");
    expect(included.get("oran-3a")).toEqual({ facultyName: "Alger", facultySlug: "alger", levelSlug: "3a" });
    expect(included.has("oran-residanat")).toBe(false);
  });

  it("gives each offer its state", () => {
    const by = { facultyName: "Alger", facultySlug: "alger", levelSlug: "3a" };
    expect(offerState({ unlocksAllYears: false, coverageEnd: null, includedBy: by }, false)).toBe("visit");
    expect(offerState({ unlocksAllYears: false, coverageEnd: "2027-01-01", includedBy: null }, false)).toBe("active");
    expect(offerState({ unlocksAllYears: false, coverageEnd: null, includedBy: null }, true)).toBe("residanat");
    expect(offerState({ unlocksAllYears: true, coverageEnd: null, includedBy: null }, true)).toBe("buy");
    expect(offerState({ unlocksAllYears: false, coverageEnd: null, includedBy: null }, false)).toBe("buy");
  });
});

describe("authorTag (V8)", () => {
  const student = { staff: false, level: null, homeFacultyId: "oran", homeFacultyName: "Oran" };

  it("shows the level here when there is one", () => {
    expect(authorTag({ ...student, level: "3A" }, "alger")).toEqual({ level: "3A", visitor: null });
  });

  it("tags a student from another home faculty as a visitor", () => {
    expect(authorTag(student, "alger")).toEqual({ level: null, visitor: "Oran" });
  });

  it("shows nothing at home, without a subscription, or for staff", () => {
    expect(authorTag(student, "oran")).toEqual({ level: null, visitor: null });
    expect(authorTag({ ...student, homeFacultyId: null, homeFacultyName: null }, "alger")).toEqual({ level: null, visitor: null });
    expect(authorTag({ ...student, staff: true }, "alger")).toEqual({ level: null, visitor: null });
  });
});
