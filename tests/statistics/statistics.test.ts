import { describe, expect, it } from "vitest";

import {
  coveragePercent,
  FEW_ANSWERS,
  mergeCoverage,
  poolHref,
  rateOf,
  shapeModuleStats,
  trainHref,
  type StatsModule,
} from "@/lib/statistics";

const modules: StatsModule[] = [
  { id: "cardio", name: "Cardiologie", courses: [{ id: "hta", name: "HTA" }, { id: "ic", name: "IC" }, { id: "tdr", name: "Troubles du rythme" }] },
  { id: "pneumo", name: "Pneumologie", courses: [{ id: "asthme", name: "Asthme" }] },
  { id: "nephro", name: "Néphrologie", courses: [{ id: "irc", name: "IRC" }, { id: "ira", name: "IRA" }] },
  { id: "gastro", name: "Gastrologie", courses: [{ id: "ulcere", name: "Ulcère" }] },
];

describe("rateOf", () => {
  it("rounds and is null without answers", () => {
    expect(rateOf(2, 3)).toBe(67);
    expect(rateOf(0, 0)).toBeNull();
  });
});

describe("shapeModuleStats", () => {
  const stats = shapeModuleStats(modules, [
    { courseId: "hta", answered: 20, correct: 16 },
    { courseId: "ic", answered: 10, correct: 4 },
    { courseId: "asthme", answered: 4, correct: 0 },
    { courseId: "irc", answered: 30, correct: 18 },
    { courseId: "ira", answered: 2, correct: 2 },
  ]);

  it("sums a module from its courses", () => {
    const cardio = stats.modules.find((m) => m.id === "cardio")!;
    expect(cardio).toMatchObject({ answered: 30, correct: 20, rate: 67, fewAnswers: false });
    expect(stats.answered).toBe(66);
    expect(stats.correct).toBe(40);
  });

  it("orders modules weakest first, few-answer modules last", () => {
    // néphro 63 %, cardio 67 %, pneumo 0 % but only 4 answers
    expect(stats.modules.map((m) => m.id)).toEqual(["nephro", "cardio", "pneumo"]);
    expect(stats.modules[2].fewAnswers).toBe(true);
  });

  it("orders courses weakest first, few answers then untouched last", () => {
    expect(stats.modules.find((m) => m.id === "cardio")!.courses.map((c) => c.id)).toEqual(["ic", "hta", "tdr"]);
    const nephro = stats.modules[0].courses;
    expect(nephro.map((c) => [c.id, c.fewAnswers])).toEqual([["irc", false], ["ira", true]]);
  });

  it("lists untouched modules with their courses", () => {
    expect(stats.untouched).toEqual([{ id: "gastro", name: "Gastrologie", courseIds: ["ulcere"], total: 0 }]);
  });

  it("keeps at most 3 priority courses with enough answers", () => {
    expect(stats.priority.map((c) => c.id)).toEqual(["ic", "irc", "hta"]);
    expect(stats.priority.every((c) => c.answered >= FEW_ANSWERS)).toBe(true);
    expect(stats.priority[0].moduleName).toBe("Cardiologie");
  });

  it("handles a year without answers", () => {
    const empty = shapeModuleStats(modules, []);
    expect(empty.modules).toEqual([]);
    expect(empty.untouched).toHaveLength(4);
    expect(empty.priority).toEqual([]);
    expect(empty.answered).toBe(0);
  });
});

describe("trainHref", () => {
  it("links one course or several", () => {
    expect(trainHref("3a", ["hta"])).toBe("/sessions/new/qcm?year=3a&course=hta");
    expect(trainHref("3a", ["hta", "ic"])).toBe("/sessions/new/qcm?year=3a&courses=hta,ic");
  });
});

describe("mergeCoverage", () => {
  const base = shapeModuleStats(modules, [
    { courseId: "hta", answered: 20, correct: 16 },
    { courseId: "ic", answered: 10, correct: 4 },
    { courseId: "irc", answered: 30, correct: 18 },
  ]);
  const stats = mergeCoverage(base, [
    { courseId: "hta", seen: 12, total: 30, wrong: 5 },
    { courseId: "ic", seen: 8, total: 8, wrong: 2 },
    { courseId: "tdr", seen: 0, total: 10, wrong: 0 },
    { courseId: "asthme", seen: 0, total: 25, wrong: 0 },
    { courseId: "irc", seen: 20, total: 40, wrong: 9 },
    { courseId: "ulcere", seen: 0, total: 15, wrong: 0 },
  ]);

  it("adds the counts to every course and sums them per module", () => {
    const cardio = stats.modules.find((m) => m.id === "cardio")!;
    expect(cardio).toMatchObject({ seen: 20, total: 48, wrong: 7 });
    expect(cardio.courses.find((c) => c.id === "tdr")).toMatchObject({ seen: 0, total: 10, wrong: 0 });
    // ira has no published question: not in the coverage rows
    expect(stats.modules.find((m) => m.id === "nephro")!.courses.find((c) => c.id === "ira")).toMatchObject({ total: 0 });
  });

  it("gives untouched modules their total and sums the year", () => {
    expect(stats.untouched.map((m) => [m.id, m.total])).toEqual([["pneumo", 25], ["gastro", 15]]);
    expect(stats.coverage).toEqual({ seen: 40, total: 128, wrong: 16 });
  });

  it("carries the counts on the priority courses", () => {
    expect(stats.priority.find((c) => c.id === "hta")).toMatchObject({ seen: 12, wrong: 5 });
  });

  it("never shows more mistakes than questions seen", () => {
    const odd = mergeCoverage(base, [{ courseId: "hta", seen: 3, total: 30, wrong: 5 }]);
    expect(odd.modules.flatMap((m) => m.courses).find((c) => c.id === "hta")!.wrong).toBe(3);
  });
});

describe("coveragePercent", () => {
  it("rounds, with no ring when there is no question", () => {
    expect(coveragePercent(412, 1280)).toBe(32);
    expect(coveragePercent(0, 0)).toBeNull();
    expect(coveragePercent(0, 50)).toBe(0);
  });

  it("is never 0 once seen nor 100 while some are left", () => {
    expect(coveragePercent(1, 1000)).toBe(1);
    expect(coveragePercent(999, 1000)).toBe(99);
    expect(coveragePercent(1000, 1000)).toBe(100);
  });
});

describe("poolHref", () => {
  it("links the builder with a pool, on one course or the whole year", () => {
    expect(poolHref("3a", "UNSEEN")).toBe("/sessions/new/qcm?year=3a&pool=UNSEEN");
    expect(poolHref("3a", "MISTAKES", "hta")).toBe("/sessions/new/qcm?year=3a&course=hta&pool=MISTAKES");
  });
});
