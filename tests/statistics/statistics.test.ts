import { describe, expect, it } from "vitest";

import { FEW_ANSWERS, rateOf, shapeModuleStats, trainHref, type StatsModule } from "@/lib/statistics";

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
    expect(stats.untouched).toEqual([{ id: "gastro", name: "Gastrologie", courseIds: ["ulcere"] }]);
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
