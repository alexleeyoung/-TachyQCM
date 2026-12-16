import { describe, expect, it } from "vitest";

import {
  caseProgress,
  caseSteps,
  caseToCorrect,
  defaultOpenRows,
  nextStepPosition,
  nextUnansweredRow,
  prevStepPosition,
  rowStatus,
  splitSeconds,
} from "@/lib/sessions/case-view";
import { initPlayerState, playerReducer, type PlayerState } from "@/lib/sessions/player-state";
import { shortcutFor } from "@/lib/sessions/shortcuts";
import type { Correction, MapEntry, PlayerData, PlayerQuestion } from "@/types/player";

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

// 1 standalone, 2–4 case "c1", 5 standalone, 6–7 case "c2"
const MAP: MapEntry[] = [
  entry(1),
  entry(2, { caseId: "c1" }),
  entry(3, { caseId: "c1", type: "QCS" }),
  entry(4, { caseId: "c1", type: "QROC" }),
  entry(5),
  entry(6, { caseId: "c2" }),
  entry(7, { caseId: "c2" }),
];
const CASE = { id: "c1", statement: "Patiente de 32 ans", imageUrl: null, imageAlt: null };

function stateAt(position: number, over: Partial<PlayerData["session"]> = {}, map = MAP): PlayerState {
  const data: PlayerData = {
    session: {
      id: "s",
      name: "S",
      mode: "BY_QCM",
      timing: "PRACTICE",
      timeLimitMinutes: null,
      deadline: null,
      completedAt: null,
      serverNow: "2026-12-10T10:00:00Z",
      questionsCount: map.length,
      year: { name: "3ème année", slug: "3a" },
      avgSecondsPerQuestion: null,
      totalTimeSec: 0,
      ...over,
    },
    map,
    questions: map.map((e) => question(e.position, { type: e.type, clinicalCase: e.caseId === "c1" ? CASE : null })),
    startPosition: position,
  };
  return initPlayerState(data);
}

const correction = (isCorrect: boolean | null): Correction => ({ correctLabels: ["A"], isCorrect, explanation: "…", modelAnswer: null, optionStats: null, commentCount: null });

describe("case steps", () => {
  it("groups each case into one step", () => {
    expect(caseSteps(MAP).map((s) => s.positions)).toEqual([[1], [2, 3, 4], [5], [6, 7]]);
  });

  it("next skips the case, previous lands on its last row", () => {
    expect(nextStepPosition(MAP, 1)).toBe(2);
    expect(nextStepPosition(MAP, 3)).toBe(5);
    expect(prevStepPosition(MAP, 5)).toBe(4);
    expect(prevStepPosition(MAP, 2)).toBe(1);
    expect(prevStepPosition(MAP, 1)).toBeNull();
    expect(nextStepPosition(MAP, 7)).toBeNull();
  });

  it("next opens a case on its first unanswered row", () => {
    const map = MAP.map((e) => (e.position === 6 ? { ...e, answered: true } : e));
    expect(nextStepPosition(map, 5)).toBe(7);
  });
});

describe("open rows", () => {
  it("opens the requested row, every row in review, the wrong ones with the filter", () => {
    expect(defaultOpenRows(MAP, 3, { completed: false, wrongOnly: false })).toEqual([3]);
    expect(defaultOpenRows(MAP, 3, { completed: true, wrongOnly: false })).toEqual([2, 3, 4]);
    const graded = MAP.map((e) => (e.position === 4 ? { ...e, result: "wrong" as const } : e));
    expect(defaultOpenRows(graded, 2, { completed: true, wrongOnly: true })).toEqual([4]);
    expect(defaultOpenRows(MAP, 1, { completed: false, wrongOnly: false })).toEqual([]);
  });

  it("rows open and close; moving inside the case keeps them, entering another case resets them", () => {
    let s = stateAt(2);
    expect(s.openRows).toEqual([2]);
    s = playerReducer(s, { type: "row", position: 3 });
    expect(s.openRows).toEqual([2, 3]);
    expect(s.position).toBe(3);
    s = playerReducer(s, { type: "row", position: 2 });
    expect(s.openRows).toEqual([3]);
    expect(s.position).toBe(3);
    s = playerReducer(s, { type: "goto", position: 4 });
    expect(s.openRows).toEqual([3, 4]);
    s = playerReducer(s, { type: "goto", position: 6 });
    expect(s.openRows).toEqual([6]);
    s = playerReducer(s, { type: "goto", position: 5 });
    expect(s.openRows).toEqual([]);
    // a row of another case can't be toggled from here
    expect(playerReducer(s, { type: "row", position: 2 })).toBe(s);
  });

  it("C4: a first QCS answer opens the next unanswered row", () => {
    let s = stateAt(3);
    s = playerReducer(s, { type: "toggle", position: 3, label: "B" });
    expect(s.position).toBe(4);
    expect(s.openRows).toEqual([3, 4]);
    // changing the QCS choice doesn't move again
    s = playerReducer({ ...s, position: 3 }, { type: "toggle", position: 3, label: "C" });
    expect(s.position).toBe(3);
  });

  it("a whole case corrected at once opens every row", () => {
    let s = stateAt(2);
    s = playerReducer(s, {
      type: "caseCorrected",
      corrections: [
        { position: 2, correction: correction(true), result: "correct" },
        { position: 3, correction: correction(false), result: "wrong" },
        { position: 4, correction: correction(null), result: "pending" },
      ],
    });
    expect(s.openRows).toEqual([2, 3, 4]);
    expect(s.map.slice(1, 4).map((e) => e.result)).toEqual(["correct", "wrong", "pending"]);
    expect(caseProgress([2, 3, 4], s.map, s.questions)).toMatchObject({ total: 3, corrected: 3, correct: 1, pending: 1 });
    expect(caseToCorrect([2, 3, 4], s.questions).open).toHaveLength(0);
  });
});

describe("case helpers", () => {
  it("lists what is left to correct and the empty rows", () => {
    const s = playerReducer(stateAt(2), { type: "toggle", position: 2, label: "A" });
    const { open, empty } = caseToCorrect([2, 3, 4], s.questions);
    expect(open.map((q) => q.position)).toEqual([2, 3, 4]);
    expect(empty.map((q) => q.position)).toEqual([3, 4]);
    expect(nextUnansweredRow([2, 3, 4], s.questions, 2)).toBe(3);
  });

  it("row status", () => {
    expect(rowStatus(entry(1), question(1))).toBe("todo");
    expect(rowStatus(entry(1), question(1, { answer: { selected: ["A"], text: "", eliminated: [], confidence: null, answered: false } }))).toBe("answered");
    expect(rowStatus(entry(1, { result: "wrong" }), question(1))).toBe("wrong");
  });

  it("splits the case time", () => {
    expect(splitSeconds(10, 3)).toEqual([4, 3, 3]);
    expect(splitSeconds(0, 2)).toEqual([0, 0]);
    expect(splitSeconds(5, 0)).toEqual([]);
  });

  it("digits open rows on a case, set the confidence elsewhere", () => {
    const key = (k: string) => ({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false });
    expect(shortcutFor(key("2"), 3)).toEqual({ type: "row", index: 2 });
    expect(shortcutFor(key("5"), 3)).toBeNull();
    expect(shortcutFor(key("2"))).toEqual({ type: "confidence", level: "UNSURE" });
  });
});
