import { describe, expect, it } from "vitest";

import { gradeChoice, selectionError } from "@/lib/sessions/grading";
import { blockRange, caseInfoByPosition, cellState, filterCounts, matchesFilter, nextMissing } from "@/lib/sessions/map";
import { canEdit, initPlayerState, playerReducer, type PlayerState } from "@/lib/sessions/player-state";
import { optionState, revealDetail, revealSummary } from "@/lib/sessions/reveal";
import { shortcutFor } from "@/lib/sessions/shortcuts";
import { swipeDirection } from "@/lib/sessions/swipe";
import { estimateRemainingMinutes, examDeadline, formatClock, formatMinutes, isPastDeadline, timerLevel } from "@/lib/sessions/time";
import type { MapEntry, PlayerData, PlayerQuestion } from "@/types/player";

const entry = (position: number, over: Partial<MapEntry> = {}): MapEntry => ({
  position,
  questionId: `q${position}`,
  type: "QCM",
  caseId: null,
  answered: false,
  flagged: false,
  result: null,
  ...over,
});

const question = (position: number, over: Partial<PlayerQuestion> = {}): PlayerQuestion => ({
  position,
  questionId: `q${position}`,
  type: "QCM",
  statement: "…",
  imageUrl: null,
  imageAlt: null,
  options: ["A", "B", "C", "D", "E"].map((label) => ({ label, text: label })),
  courseName: "HTA",
  examLabel: "Cardiologie 2024 · P2 · Externat",
  clinicalCase: null,
  favorite: false,
  note: null,
  answer: { selected: [], text: "", eliminated: [], confidence: null, answered: false },
  correction: null,
  ...over,
});

function state(timing: "PRACTICE" | "EXAM", questions: PlayerQuestion[], completed = false): PlayerState {
  const data: PlayerData = {
    session: {
      id: "s",
      name: "S",
      mode: "BY_QCM",
      timing,
      timeLimitMinutes: null,
      deadline: null,
      completedAt: completed ? new Date().toISOString() : null,
      serverNow: new Date().toISOString(),
      questionsCount: questions.length,
      year: { name: "3ème année", slug: "3a" },
      avgSecondsPerQuestion: null,
      totalTimeSec: 0,
    },
    map: questions.map((q) => entry(q.position, { type: q.type })),
    questions,
    startPosition: 1,
  };
  return initPlayerState(data);
}

describe("grading", () => {
  it("QCM is all-or-nothing", () => {
    expect(gradeChoice(["A", "C"], ["C", "A"])).toBe(true);
    expect(gradeChoice(["A", "C"], ["A"])).toBe(false);
    expect(gradeChoice(["A", "C"], ["A", "C", "D"])).toBe(false);
    expect(gradeChoice(["B"], ["B", "B"])).toBe(true);
  });

  it("validates selections", () => {
    const labels = ["A", "B", "C"];
    expect(selectionError("QCM", labels, [])).toBe("empty");
    expect(selectionError("QCS", labels, ["A", "B"])).toBe("single");
    expect(selectionError("QCM", labels, ["Z"])).toBe("unknown");
    expect(selectionError("QCM", labels, ["A", "A"])).toBe("unknown");
    expect(selectionError("QCM", labels, ["A"], ["A"])).toBe("eliminated");
    expect(selectionError("QCS", labels, ["B"])).toBeNull();
  });
});

describe("reveal", () => {
  it("gives each option its state", () => {
    expect(optionState("A", ["A"], ["A", "C"])).toBe("correct-selected");
    expect(optionState("B", ["B"], ["A", "C"])).toBe("wrong-selected");
    expect(optionState("C", ["A"], ["A", "C"])).toBe("missed");
    expect(optionState("D", ["A"], ["A", "C"])).toBe("neutral");
  });

  it("describes how close the student was", () => {
    const summary = revealSummary(["A", "B"], ["A", "C", "D"]);
    expect(summary).toEqual({ found: 1, totalCorrect: 3, wrongSelected: 1 });
    expect(revealDetail(summary)).toBe("1 bonne réponse sur 3 trouvée · 1 option fausse cochée");
    expect(revealDetail(revealSummary(["A", "C"], ["A", "C", "D"]))).toBe("2 bonnes réponses sur 3 trouvées");
  });
});

describe("question map", () => {
  const entries = [
    entry(1, { answered: true, result: "correct" }),
    entry(2, { answered: true, result: "wrong", flagged: true }),
    entry(3, { caseId: "c1" }),
    entry(4, { caseId: "c1", answered: true }),
    entry(5, { caseId: "c1" }),
    entry(6, { caseId: "c2", answered: true, result: "pending" }),
  ];

  it("filters and counts", () => {
    expect(filterCounts(entries)).toEqual({ ALL: 6, UNANSWERED: 2, FLAGGED: 1, WRONG: 1 });
    expect(entries.filter((e) => matchesFilter(e, "UNANSWERED")).map((e) => e.position)).toEqual([3, 5]);
  });

  it("cell states", () => {
    expect(entries.map(cellState)).toEqual(["correct", "wrong", "unanswered", "answered", "unanswered", "pending"]);
  });

  it("numbers clinical cases and their questions", () => {
    const cases = caseInfoByPosition(entries);
    expect(cases.get(4)).toEqual({ caseNumber: 1, index: 2, total: 3, first: false, last: false });
    expect(cases.get(6)).toMatchObject({ caseNumber: 2, index: 1, total: 1, first: true, last: true });
    expect(cases.has(1)).toBe(false);
  });

  it("never splits a clinical case between blocks", () => {
    expect(blockRange(entries, 1, 3)).toEqual({ from: 1, to: 5 });
    expect(blockRange(entries, 1, 2)).toEqual({ from: 1, to: 2 });
    expect(blockRange(entries, 6, 20)).toEqual({ from: 6, to: 6 });
    expect(blockRange(entries, 99, 20)).toEqual({ from: 6, to: 6 });
  });

  it("finds the next question to load", () => {
    const loaded = new Set([1, 2, 3]);
    expect(nextMissing(1, (p) => loaded.has(p), 6)).toBe(4);
    expect(nextMissing(1, (p) => loaded.has(p), 3)).toBeNull();
  });
});

describe("time", () => {
  it("computes the exam deadline", () => {
    const start = new Date("2026-12-03T10:00:00Z");
    expect(examDeadline(start, 30)?.toISOString()).toBe("2026-12-03T10:30:00.000Z");
    expect(examDeadline(null, 30)).toBeNull();
    const deadline = examDeadline(start, 30);
    expect(isPastDeadline(deadline, new Date("2026-12-03T10:30:20Z"))).toBe(false);
    expect(isPastDeadline(deadline, new Date("2026-12-03T10:30:40Z"))).toBe(true);
  });

  it("formats the clock and the levels", () => {
    expect(formatClock(18 * 60_000 + 42_000)).toBe("18:42");
    expect(formatClock(3_909_000)).toBe("1:05:09");
    expect(formatClock(-5)).toBe("00:00");
    expect(timerLevel(10 * 60_000)).toBe("normal");
    expect(timerLevel(4 * 60_000)).toBe("warning");
    expect(timerLevel(30_000)).toBe("danger");
  });

  it("estimates the remaining time", () => {
    const entries = [entry(1, { answered: true }), entry(2), entry(3, { caseId: "c" })];
    expect(estimateRemainingMinutes(entries, null)).toBe(5); // 90 s + 180 s
    expect(estimateRemainingMinutes(entries, 60)).toBe(2);
    expect(formatMinutes(16)).toBe("16 min");
    expect(formatMinutes(65)).toBe("1 h 05");
  });
});

describe("shortcuts and swipe", () => {
  const key = (k: string, shift = false) => ({ key: k, shiftKey: shift, ctrlKey: false, metaKey: false, altKey: false });

  it("maps keys to actions", () => {
    expect(shortcutFor(key("b"))).toEqual({ type: "toggle", label: "B" });
    expect(shortcutFor(key("C", true))).toEqual({ type: "eliminate", label: "C" });
    expect(shortcutFor(key("2"))).toEqual({ type: "confidence", level: "UNSURE" });
    expect(shortcutFor(key("Enter"))).toEqual({ type: "primary" });
    expect(shortcutFor(key("ArrowRight"))).toEqual({ type: "next" });
    expect(shortcutFor(key("f"))).toEqual({ type: "flag" });
    expect(shortcutFor({ ...key("a"), ctrlKey: true })).toBeNull();
    expect(shortcutFor(key("z"))).toBeNull();
  });

  it("detects horizontal swipes only", () => {
    expect(swipeDirection(-100, 10)).toBe("next");
    expect(swipeDirection(100, 10)).toBe("prev");
    expect(swipeDirection(30, 0)).toBeNull();
    expect(swipeDirection(-100, 90)).toBeNull();
  });
});

describe("player reducer", () => {
  it("QCS replaces, QCM adds; crossed-out options can't be selected", () => {
    let s = state("PRACTICE", [question(1, { type: "QCS" }), question(2)]);
    s = playerReducer(s, { type: "toggle", position: 1, label: "A" });
    s = playerReducer(s, { type: "toggle", position: 1, label: "B" });
    expect(s.questions[1].answer.selected).toEqual(["B"]);

    s = playerReducer(s, { type: "toggle", position: 2, label: "C" });
    s = playerReducer(s, { type: "toggle", position: 2, label: "A" });
    expect(s.questions[2].answer.selected).toEqual(["A", "C"]);

    s = playerReducer(s, { type: "eliminate", position: 2, label: "A" });
    expect(s.questions[2].answer).toMatchObject({ selected: ["C"], eliminated: ["A"] });
    s = playerReducer(s, { type: "toggle", position: 2, label: "A" });
    expect(s.questions[2].answer.selected).toEqual(["C"]);
  });

  it("locks a practice answer once corrected (P1), keeps exam answers editable (P2)", () => {
    const correction = { correctLabels: ["A"], isCorrect: true, explanation: null, modelAnswer: null, optionStats: null, commentCount: null };
    let s = state("PRACTICE", [question(1)]);
    s = playerReducer(s, { type: "toggle", position: 1, label: "A" });
    s = playerReducer(s, { type: "corrected", position: 1, correction, result: "correct" });
    expect(s.map[0]).toMatchObject({ answered: true, result: "correct" });
    expect(canEdit(s, s.questions[1])).toBe(false);
    expect(playerReducer(s, { type: "toggle", position: 1, label: "B" })).toBe(s);

    let e = state("EXAM", [question(1)]);
    e = playerReducer(e, { type: "toggle", position: 1, label: "A" });
    expect(e.dirty[1]).toBe(true);
    e = playerReducer(e, { type: "saved", position: 1, answered: true });
    expect(e.dirty[1]).toBe(false);
    expect(canEdit(e, e.questions[1])).toBe(true);
    expect(e.map[0].result).toBeNull();

    const done = state("EXAM", [question(1)], true);
    expect(canEdit(done, done.questions[1])).toBe(false);
  });

  it("never overwrites a loaded question and stays within the session", () => {
    let s = state("PRACTICE", [question(1), question(2)]);
    s = playerReducer(s, { type: "toggle", position: 1, label: "A" });
    s = playerReducer(s, { type: "loaded", questions: [question(1)] });
    expect(s.questions[1].answer.selected).toEqual(["A"]);
    expect(playerReducer(s, { type: "goto", position: 3 })).toBe(s);
    expect(playerReducer(s, { type: "goto", position: 2 }).position).toBe(2);
  });
});
