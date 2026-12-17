import { describe, expect, it } from "vitest";

import {
  EMPTY_FILTERS,
  MAX_SESSION_QUESTIONS,
  computeFacets,
  effectiveLimit,
  estimateMinutes,
  formatDuration,
  groupMatches,
  relaxSuggestions,
  yearRangeSummary,
  yearsInRange,
  type QuestionFilters,
  type QuestionGroup,
} from "@/lib/sessions/filters";
import { MAX_SESSION_EXAMS, createQcmSessionSchema } from "@/lib/validations/session";

describe("yearsInRange", () => {
  const years = [2018, 2019, 2020, 2021, 2022];
  it("keeps the years between Depuis and Jusqu'à, a missing bound being open", () => {
    expect(yearsInRange(years, null, null)).toEqual(years);
    expect(yearsInRange(years, 2019, 2021)).toEqual([2019, 2020, 2021]);
    expect(yearsInRange(years, 2021, null)).toEqual([2021, 2022]);
    expect(yearsInRange(years, null, 2018)).toEqual([2018]);
  });
});

describe("yearRangeSummary", () => {
  const years = [2018, 2019, 2020, 2021, 2022];
  const counts = new Map([
    [2018, 10],
    [2019, 0],
    [2020, 5],
    [2022, 7],
  ]);
  it("sums every year without a bound", () => {
    expect(yearRangeSummary(years, counts, null, null)).toEqual({
      label: "Toutes les années",
      questions: 22,
      years: [2022, 2021, 2020, 2019, 2018],
    });
  });
  it("labels a range by its exam years, newest first", () => {
    const s = yearRangeSummary(years, counts, 2019, null);
    expect(s.label).toBe("2019 → 2022 · 4 ans");
    expect(s.questions).toBe(12);
    expect(s.years).toEqual([2022, 2021, 2020, 2019]);
  });
  it("shows a single year alone", () => {
    expect(yearRangeSummary(years, counts, 2020, 2020)).toMatchObject({ label: "2020", questions: 5 });
  });
});

const g = (over: Partial<QuestionGroup>): QuestionGroup => ({
  courseId: "hta",
  kind: "QCM",
  examYear: 2024,
  sourceKind: "EXTERNAT",
  seen: false,
  wrong: false,
  favorite: false,
  count: 1,
  ...over,
});

const GROUPS: QuestionGroup[] = [
  g({ courseId: "hta", kind: "QCM", examYear: 2022, count: 10 }),
  g({ courseId: "hta", kind: "QCS", examYear: 2024, sourceKind: "RESIDANAT", count: 4, seen: true, wrong: true }),
  g({ courseId: "ic", kind: "CAS_CLINIQUE", examYear: 2024, count: 6, seen: true, favorite: true }),
  g({ courseId: "asthme", kind: "QROC", examYear: 2023, sourceKind: "RESIDANAT", count: 3 }),
];

const f = (over: Partial<QuestionFilters>): QuestionFilters => ({ ...EMPTY_FILTERS, ...over });

describe("groupMatches", () => {
  it("needs a selected course", () => {
    expect(groupMatches(GROUPS[0], f({}))).toBe(false);
    expect(groupMatches(GROUPS[0], f({ courseIds: ["hta"] }))).toBe(true);
  });

  it("treats empty type and source lists as no restriction, and several as OR", () => {
    const filters = f({ courseIds: ["hta"], types: ["QCM", "QCS"] });
    expect(groupMatches(GROUPS[0], filters)).toBe(true);
    expect(groupMatches(GROUPS[1], filters)).toBe(true);
    expect(groupMatches(GROUPS[1], f({ courseIds: ["hta"], sourceKinds: ["EXTERNAT"] }))).toBe(false);
  });

  it("applies the year range inclusively (≥ from, ≤ to)", () => {
    const filters = f({ courseIds: ["hta"], yearFrom: 2022, yearTo: 2023 });
    expect(groupMatches(GROUPS[0], filters)).toBe(true);
    expect(groupMatches(GROUPS[1], filters)).toBe(false);
  });

  it("applies the question pools", () => {
    const base = { courseIds: ["hta", "ic"] };
    expect(groupMatches(GROUPS[0], f({ ...base, pool: "UNSEEN" }))).toBe(true);
    expect(groupMatches(GROUPS[1], f({ ...base, pool: "UNSEEN" }))).toBe(false);
    expect(groupMatches(GROUPS[1], f({ ...base, pool: "MISTAKES" }))).toBe(true);
    expect(groupMatches(GROUPS[2], f({ ...base, pool: "FAVORITES" }))).toBe(true);
  });
});

describe("computeFacets", () => {
  it("counts each facet without its own filter", () => {
    const facets = computeFacets(GROUPS, f({ courseIds: ["hta"], types: ["QCM"] }));
    expect(facets.total).toBe(10);
    // Course counts ignore the course filter but keep the type filter
    expect(facets.byCourse.get("hta")).toBe(10);
    expect(facets.byCourse.get("ic")).toBeUndefined();
    // Type counts ignore the type filter
    expect(facets.byType.get("QCS")).toBe(4);
    expect(facets.byPool.get("MISTAKES")).toBe(0);
  });

  it("describes the whole year when no course is chosen", () => {
    const facets = computeFacets(GROUPS, f({}));
    expect(facets.total).toBe(0);
    expect(facets.byPool.get("ALL")).toBe(23);
    expect(facets.bySource.get("RESIDANAT")).toBe(7);
    expect(facets.byYear.get(2024)).toBe(10);
  });
});

describe("relaxSuggestions", () => {
  it("offers the active filters whose removal gives questions, best first", () => {
    const filters = f({ courseIds: ["ic"], sourceKinds: ["RESIDANAT"], yearFrom: 2030 });
    const suggestions = relaxSuggestions(GROUPS, filters);
    expect(suggestions).toEqual([]); // removing only one of the two blocking filters is not enough

    const one = relaxSuggestions(GROUPS, f({ courseIds: ["hta"], yearFrom: 2030, pool: "MISTAKES" }));
    expect(one).toEqual([{ key: "year", label: "Toutes les années", count: 4 }]);
  });

  it("suggests nothing without a course", () => {
    expect(relaxSuggestions(GROUPS, f({ yearFrom: 2030 }))).toEqual([]);
  });
});

describe("time and limit", () => {
  it("estimates 1.5 min per question and 3 min per clinical-case question", () => {
    expect(estimateMinutes(20, 0)).toBe(30);
    expect(estimateMinutes(20, 1)).toBe(60);
    expect(estimateMinutes(10, 0.5)).toBe(23);
  });

  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(220)).toBe("3 h 40");
    expect(formatDuration(65)).toBe("1 h 05");
  });

  it("uses every question by default and clamps a chosen number", () => {
    expect(effectiveLimit(null, 142)).toBe(142);
    expect(effectiveLimit(40, 142)).toBe(40);
    expect(effectiveLimit(40, 12)).toBe(12);
    expect(effectiveLimit(0, 12)).toBe(1);
    expect(effectiveLimit(null, 0)).toBe(0);
  });

  it("never keeps more than 350 questions", () => {
    expect(MAX_SESSION_QUESTIONS).toBe(350);
    expect(effectiveLimit(null, 512)).toBe(350);
    expect(effectiveLimit(400, 512)).toBe(350);
    expect(effectiveLimit(200, 512)).toBe(200);
    expect(effectiveLimit(null, 350)).toBe(350);
  });

  it("refuses a chosen limit above 350", () => {
    const base = {
      filters: { yearId: "y", courseIds: ["c"], pool: "ALL", types: [], yearFrom: null, yearTo: null, sourceKinds: [] },
      name: "",
      timing: "PRACTICE",
      timeLimitMinutes: null,
      shuffle: false,
    };
    expect(createQcmSessionSchema.safeParse({ ...base, limit: 350 }).success).toBe(true);
    expect(createQcmSessionSchema.safeParse({ ...base, limit: 351 }).success).toBe(false);
    expect(createQcmSessionSchema.safeParse({ ...base, limit: null }).success).toBe(true);
  });

  it("caps exam sessions at 6 exams", () => {
    expect(MAX_SESSION_EXAMS).toBe(6);
  });
});
