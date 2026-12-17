import { describe, expect, it } from "vitest";

import {
  answerLine,
  attemptProgress,
  canShowScore,
  confidenceSummary,
  defaultReviewTab,
  examOrderOf,
  formatDuration,
  hideResults,
  isRevealed,
  progressText,
  reviewNumbers,
  reviewResult,
  reviewTabs,
  rowsOfTab,
  shapeBreakdowns,
  statsTotals,
  typeCountsOf,
} from "@/lib/sessions/session-stats";
import type { ReviewRow, StatsGroup } from "@/types/session-history";

function group(patch: Partial<StatsGroup>): StatsGroup {
  return {
    moduleId: "cardio",
    moduleName: "Cardiologie",
    moduleSort: 1,
    courseId: "hta",
    courseName: "HTA",
    kind: "QCM",
    examId: "e2024",
    examYear: 2024,
    confidence: null,
    total: 4,
    answered: 4,
    correct: 3,
    wrong: 1,
    timeSec: 120,
    timedCount: 4,
    flagged: 0,
    ...patch,
  };
}

const groups: StatsGroup[] = [
  group({}),
  group({ courseId: "ic", courseName: "Insuffisance cardiaque", kind: "CAS_CLINIQUE", examId: "e2019", examYear: 2019, total: 5, answered: 5, correct: 1, wrong: 4, flagged: 2 }),
  group({ moduleId: "pneumo", moduleName: "Pneumologie", moduleSort: 2, courseId: "asthme", courseName: "Asthme", kind: "QCS", total: 3, answered: 1, correct: 1, wrong: 0, timeSec: 30, timedCount: 1 }),
];

describe("shapeBreakdowns", () => {
  it("adds up to the totals in every breakdown", () => {
    const totals = statsTotals(groups);
    expect(totals).toMatchObject({ total: 12, answered: 10, correct: 5, wrong: 5, flagged: 2, timeSec: 270, timedCount: 9 });
    const b = shapeBreakdowns(groups, true);
    for (const items of [b.modules, b.courses, b.types, b.years]) {
      expect(items.reduce((n, i) => n + i.total, 0)).toBe(totals.total);
      expect(items.reduce((n, i) => n + i.correct, 0)).toBe(totals.correct);
    }
  });

  it("puts the weakest first", () => {
    const { courses, modules } = shapeBreakdowns(groups, true);
    expect(courses.map((c) => [c.label, c.score])).toEqual([
      ["Insuffisance cardiaque", 20],
      ["HTA", 75],
      ["Asthme", 100],
    ]);
    expect(modules.map((m) => [m.label, m.score])).toEqual([
      ["Cardiologie", 44],
      ["Pneumologie", 100],
    ]);
  });

  it("shows modules only for a mixed session and years only across two years", () => {
    const single = groups.slice(0, 1);
    expect(shapeBreakdowns(single, true).modules).toEqual([]);
    expect(shapeBreakdowns(single, true).years).toEqual([]);
    expect(shapeBreakdowns(groups.slice(0, 2), true).modules).toEqual([]);
    expect(shapeBreakdowns(groups.slice(0, 2), true).years.map((y) => y.label)).toEqual(["2019", "2024"]);
  });

  it("has no exam breakdown for a QCM session", () => {
    expect(shapeBreakdowns(groups, true).exams).toEqual([]);
  });
});

describe("exam sessions", () => {
  // Session order: 2024 first, then 2019 (not weakest first), Pneumologie's group is in the 2024 exam
  const exams = [
    { id: "e2024", label: "Cardiologie 2024 · P2 · Externat" },
    { id: "e2019", label: "Cardiologie 2019 · P1 · Externat" },
  ];

  it("shows the exams in the session order, adding up to the totals", () => {
    const b = shapeBreakdowns(groups, true, exams);
    expect(b.exams.map((e) => [e.label, e.total, e.score])).toEqual([
      ["Cardiologie 2024 · P2 · Externat", 7, 80],
      ["Cardiologie 2019 · P1 · Externat", 5, 20],
    ]);
    const totals = statsTotals(groups);
    expect(b.exams.reduce((n, e) => n + e.total, 0)).toBe(totals.total);
    expect(b.exams.reduce((n, e) => n + e.correct, 0)).toBe(totals.correct);
  });

  it("drops the year breakdown, hides the exam bar for one exam, keeps modules only with two", () => {
    expect(shapeBreakdowns(groups, true, exams).years).toEqual([]);
    expect(shapeBreakdowns(groups, true, exams).modules).toHaveLength(2);
    const oneExam = groups.slice(0, 1);
    const b = shapeBreakdowns(oneExam, true, exams.slice(0, 1));
    expect(b.exams).toEqual([]);
    expect(b.modules).toEqual([]);
  });

  it("hides the exam scores while the score is hidden", () => {
    expect(shapeBreakdowns(groups, false, exams).exams.every((e) => e.score === null)).toBe(true);
  });

  it("numbers the review rows by exam: Examen 2 · Q 14", () => {
    const rows = [
      { position: 1, examId: "a" },
      { position: 2, examId: "a" },
      { position: 3, examId: "b" },
      { position: 4, examId: "b" },
    ];
    expect(reviewNumbers(rows, ["a", "b"])).toEqual(["Examen 1 · Q 1", "Examen 1 · Q 2", "Examen 2 · Q 1", "Examen 2 · Q 2"]);
    expect(reviewNumbers(rows, ["a"])).toEqual(["Q1", "Q2", "Q3", "Q4"]);
    expect(reviewNumbers(rows)).toEqual(["Q1", "Q2", "Q3", "Q4"]);
  });

  it("orders the exams by their first question", () => {
    const order = examOrderOf([{ id: "a" }, { id: "b" }], [{ position: 5, examId: "a" }, { position: 1, examId: "b" }]);
    expect(order.map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("keeps a course without answers last, with no score", () => {
    const { courses } = shapeBreakdowns([...groups, group({ courseId: "x", courseName: "Valvulopathies", answered: 0, correct: 0, wrong: 0 })], true);
    expect(courses.at(-1)).toMatchObject({ label: "Valvulopathies", score: null });
  });

  it("hides every score while the score is hidden", () => {
    const b = shapeBreakdowns(hideResults(groups), false);
    expect([...b.courses, ...b.types].every((i) => i.score === null && i.correct === 0 && i.wrong === 0)).toBe(true);
    expect(statsTotals(hideResults(groups))).toMatchObject({ answered: 10, correct: 0, wrong: 0 });
  });

  it("counts the types for the header", () => {
    expect(typeCountsOf(groups)).toEqual({ QCM: 4, CAS_CLINIQUE: 5, QCS: 3 });
  });
});

describe("confidenceSummary", () => {
  it("is null when the picker was never used", () => {
    expect(confidenceSummary(groups)).toBeNull();
  });

  it("gives the share correct per level and the sure-but-wrong count", () => {
    const summary = confidenceSummary([
      group({ confidence: "SURE", answered: 10, correct: 8, wrong: 2 }),
      group({ confidence: "GUESS", answered: 10, correct: 3, wrong: 7 }),
      group({ confidence: null, answered: 5, correct: 0, wrong: 5 }),
    ]);
    expect(summary?.shares.map((s) => [s.label, s.share])).toEqual([
      ["Sûr", 80],
      ["Pas sûr", null],
      ["Au hasard", 30],
    ]);
    expect(summary?.sureButWrong).toBe(2);
  });
});

describe("score visibility", () => {
  it("hides the score of an unfinished exam only", () => {
    expect(canShowScore({ timing: "EXAM", completedAt: null })).toBe(false);
    expect(canShowScore({ timing: "EXAM", completedAt: "2026-12-17T10:00:00.000Z" })).toBe(true);
    expect(canShowScore({ timing: "PRACTICE", completedAt: null })).toBe(true);
  });

  it("reveals a practice answer once answered, an exam answer once finished", () => {
    expect(isRevealed({ timing: "PRACTICE", completedAt: null }, true)).toBe(true);
    expect(isRevealed({ timing: "PRACTICE", completedAt: null }, false)).toBe(false);
    expect(isRevealed({ timing: "EXAM", completedAt: null }, true)).toBe(false);
    expect(isRevealed({ timing: "EXAM", completedAt: "2026-12-17T10:00:00.000Z" }, false)).toBe(true);
  });
});

describe("formatDuration", () => {
  it("reads seconds, minutes and hours", () => {
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(12 * 60 + 10)).toBe("12 min");
    expect(formatDuration(72 * 60)).toBe("1 h 12 min");
    expect(formatDuration(120 * 60)).toBe("2 h");
    expect(formatDuration(-3)).toBe("0 s");
  });
});

describe("attemptProgress", () => {
  it("compares only the questions graded in both attempts", () => {
    const previous = new Map<string, boolean | null>([["a", false], ["b", true], ["c", false], ["d", null], ["gone", true]]);
    const current = new Map<string, boolean | null>([["a", true], ["b", true], ["c", true], ["d", true], ["new", false]]);
    const p = attemptProgress(previous, current);
    expect(p).toEqual({ shared: 3, before: 33, after: 100, delta: 67 });
    expect(progressText(p!)).toBe("33 % → 100 % (+67 points)");
  });

  it("is null without a shared graded question", () => {
    expect(attemptProgress(new Map([["a", null]]), new Map([["a", true]]))).toBeNull();
  });

  it("writes a drop with a minus sign", () => {
    expect(progressText({ shared: 4, before: 75, after: 50, delta: -25 })).toBe("75 % → 50 % (−25 points)");
  });
});

describe("review list", () => {
  const row = (patch: Partial<ReviewRow>): ReviewRow => ({
    position: 1,
    number: "Q1",
    examId: "e2024",
    kind: "QCM",
    courseName: "HTA",
    examLabel: "Cardiologie 2024 · P2 · Externat",
    excerpt: "…",
    flagged: false,
    selected: [],
    correctLabels: null,
    result: "unanswered",
    ...patch,
  });
  const rows = [
    row({ position: 1, result: "wrong", selected: ["B", "D"], correctLabels: ["B", "C"] }),
    row({ position: 2, result: "correct", flagged: true, selected: ["A"], correctLabels: ["A"] }),
    row({ position: 3 }),
  ];

  it("counts each tab and hides Fausses while the score is hidden", () => {
    expect(reviewTabs(rows, true)).toEqual([
      { tab: "wrong", count: 1 },
      { tab: "flagged", count: 1 },
      { tab: "unanswered", count: 1 },
      { tab: "all", count: 3 },
    ]);
    expect(reviewTabs(rows, false).map((t) => t.tab)).toEqual(["flagged", "unanswered", "all"]);
    expect(rowsOfTab(rows, "flagged").map((r) => r.position)).toEqual([2]);
    expect(defaultReviewTab(rows, true)).toBe("wrong");
    expect(defaultReviewTab(rows, false)).toBe("all");
  });

  it("says what was ticked, the answer only once corrected", () => {
    expect(answerLine(rows[0])).toBe("Tu as coché B, D · Réponse : B, C");
    expect(answerLine(row({ result: "hidden", selected: ["A"] }))).toBe("Tu as coché A");
    expect(answerLine(rows[2])).toBeNull();
  });

  it("decides the result of a row", () => {
    expect(reviewResult(false, true, null)).toBe("unanswered");
    expect(reviewResult(true, false, false)).toBe("hidden");
    expect(reviewResult(true, true, null)).toBe("pending");
    expect(reviewResult(true, true, false)).toBe("wrong");
  });
});
