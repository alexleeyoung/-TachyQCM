import { describe, expect, it } from "vitest";

import { builderReducer, initialBuilderState, type ModuleCourses } from "@/lib/sessions/builder-state";
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { hotCourseIds, weakestCourseIds } from "@/lib/sessions/insights";
import { filtersFromParams, filtersToSearch } from "@/lib/sessions/url";
import { questionFiltersSchema } from "@/lib/validations/session";

const MODULES: ModuleCourses = new Map([
  ["cardio", ["hta", "ic"]],
  ["pneumo", ["asthme", "bpco"]],
]);
const reduce = builderReducer(MODULES);
const start = initialBuilderState(EMPTY_FILTERS, MODULES);

describe("builderReducer", () => {
  it("opens a module without selecting its courses", () => {
    const s = reduce(start, { type: "toggleModule", moduleId: "cardio" });
    expect(s.moduleIds).toEqual(["cardio"]);
    expect(s.filters.courseIds).toEqual([]);
  });

  it("drops a module's courses when the module is closed", () => {
    let s = reduce(start, { type: "toggleModule", moduleId: "cardio" });
    s = reduce(s, { type: "toggleModule", moduleId: "pneumo" });
    s = reduce(s, { type: "setModuleCourses", moduleId: "cardio", all: true });
    s = reduce(s, { type: "toggleCourse", courseId: "asthme" });
    s = reduce(s, { type: "toggleModule", moduleId: "cardio" });
    expect(s.filters.courseIds).toEqual(["asthme"]);
    expect(s.moduleIds).toEqual(["pneumo"]);
  });

  it("resets the slider to 'all' when the filters change", () => {
    let s = reduce(start, { type: "setCourses", courseIds: ["hta"] });
    s = reduce(s, { type: "limit", limit: 10 });
    s = reduce(s, { type: "types", types: ["QCS"] });
    expect(s.limit).toBeNull();
  });

  it("keeps the year range ordered", () => {
    let s = reduce(start, { type: "yearTo", year: 2020 });
    s = reduce(s, { type: "yearFrom", year: 2023 });
    expect([s.filters.yearFrom, s.filters.yearTo]).toEqual([2023, 2023]);
  });

  it("opens the modules of courses selected from outside (weak courses, undo)", () => {
    const s = reduce(start, { type: "selectCourses", courseIds: ["bpco"] });
    expect(s.moduleIds).toEqual(["pneumo"]);
    expect(s.filters.courseIds).toEqual(["bpco"]);
  });
});

describe("URL state", () => {
  const yearCourses = new Set(["hta", "ic", "asthme"]);

  it("round-trips the filters", () => {
    const filters = { ...EMPTY_FILTERS, courseIds: ["hta", "ic"], pool: "MISTAKES" as const, types: ["QCM" as const], yearFrom: 2018, yearTo: 2024, sourceKinds: ["RESIDANAT" as const] };
    const search = filtersToSearch("3a", filters);
    const params = Object.fromEntries(new URLSearchParams(search));
    expect(filtersFromParams(params, yearCourses)).toEqual(filters);
  });

  it("drops unknown values and merges the dashboard's single course", () => {
    const parsed = filtersFromParams({ courses: "hta,other", course: "asthme", pool: "HACK", types: "QCM,XYZ", from: "2025", to: "2019" }, yearCourses);
    expect(parsed.courseIds).toEqual(["hta", "asthme"]);
    expect(parsed.pool).toBe("ALL");
    expect(parsed.types).toEqual(["QCM"]);
    expect([parsed.yearFrom, parsed.yearTo]).toEqual([2019, 2025]);
  });

  it("reads the exam type from kind= and ignores the old src=", () => {
    expect(filtersFromParams({ kind: "EXTERNAT,ORAN" }, yearCourses).sourceKinds).toEqual(["EXTERNAT"]);
    expect(filtersFromParams({ src: "RESIDANAT" }, yearCourses).sourceKinds).toEqual([]);
    expect(filtersToSearch("3a", { ...EMPTY_FILTERS, sourceKinds: ["RESIDANAT"] })).toBe("?year=3a&kind=RESIDANAT");
  });
});

describe("questionFiltersSchema", () => {
  const valid = { yearId: "y", courseIds: ["a"], pool: "ALL", types: [], yearFrom: null, yearTo: null, sourceKinds: [] };

  it("accepts a valid selection", () => {
    expect(questionFiltersSchema.safeParse(valid).success).toBe(true);
  });

  it("refuses no course, an inverted range and unknown kinds", () => {
    expect(questionFiltersSchema.safeParse({ ...valid, courseIds: [] }).success).toBe(false);
    expect(questionFiltersSchema.safeParse({ ...valid, yearFrom: 2024, yearTo: 2020 }).success).toBe(false);
    expect(questionFiltersSchema.safeParse({ ...valid, sourceKinds: ["WILAYA"] }).success).toBe(false);
  });
});

describe("insights", () => {
  it("flags the courses in the most exams (top 20 %, at least 2 exams)", () => {
    const counts = [
      { courseId: "a", examCount: 6 },
      { courseId: "b", examCount: 2 },
      { courseId: "c", examCount: 1 },
      { courseId: "d", examCount: 1 },
      { courseId: "e", examCount: 1 },
    ];
    expect([...hotCourseIds(counts)]).toEqual(["a"]);
    expect(hotCourseIds([{ courseId: "x", examCount: 1 }]).size).toBe(0);
  });

  it("picks the weakest courses with enough answers", () => {
    const mastery = [
      { courseId: "a", answered: 20, rate: 30 },
      { courseId: "b", answered: 3, rate: 0 },
      { courseId: "c", answered: 10, rate: 55 },
    ];
    expect(weakestCourseIds(mastery, new Set(["a", "b", "c"]))).toEqual(["a", "c"]);
    expect(weakestCourseIds(mastery, new Set(["c"]))).toEqual(["c"]);
  });
});
