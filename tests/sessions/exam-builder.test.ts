import { describe, expect, it } from "vitest";

import {
  INITIAL_EXAM_BUILDER_STATE,
  examBuilderReducer,
  isSelectionFull,
  type ExamBuilderAction,
  type ExamBuilderState,
} from "@/lib/sessions/exam-builder-state";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

const run = (actions: ExamBuilderAction[], from: ExamBuilderState = INITIAL_EXAM_BUILDER_STATE) =>
  actions.reduce(examBuilderReducer, from);

const pick = (...ids: string[]): ExamBuilderAction[] => ids.map((examId) => ({ type: "toggleExam", examId }));

describe("exam builder: selection", () => {
  it("adds exams in the order they are tapped and removes them on a second tap", () => {
    expect(run(pick("a", "b", "c")).examIds).toEqual(["a", "b", "c"]);
    expect(run(pick("a", "b", "c", "b")).examIds).toEqual(["a", "c"]);
  });

  it("refuses an 11th exam but still lets one be removed", () => {
    const ids = Array.from({ length: MAX_SESSION_EXAMS }, (_, i) => `e${i}`);
    const full = run(pick(...ids));
    expect(isSelectionFull(full.examIds)).toBe(true);
    expect(run(pick("extra"), full).examIds).toEqual(ids);
    expect(run(pick("e3"), full).examIds).toHaveLength(MAX_SESSION_EXAMS - 1);
  });

  it("removes one exam with ×", () => {
    expect(run([...pick("a", "b"), { type: "removeExam", examId: "a" }]).examIds).toEqual(["b"]);
  });

  it("resets the time limit to the estimate when the selection changes", () => {
    const s = run([...pick("a"), { type: "timeLimit", minutes: 90 }]);
    expect(s.timeLimit).toBe(90);
    expect(run(pick("b"), s).timeLimit).toBeNull();
  });
});

describe("exam builder: reorder", () => {
  const base = run(pick("a", "b", "c"));

  it("moves an exam up and down", () => {
    expect(run([{ type: "moveExam", examId: "c", offset: -1 }], base).examIds).toEqual(["a", "c", "b"]);
    expect(run([{ type: "moveExam", examId: "a", offset: 1 }], base).examIds).toEqual(["b", "a", "c"]);
  });

  it("ignores moves past either end or of an unknown exam", () => {
    expect(run([{ type: "moveExam", examId: "a", offset: -1 }], base).examIds).toEqual(["a", "b", "c"]);
    expect(run([{ type: "moveExam", examId: "c", offset: 1 }], base).examIds).toEqual(["a", "b", "c"]);
    expect(run([{ type: "moveExam", examId: "z", offset: 1 }], base).examIds).toEqual(["a", "b", "c"]);
  });
});

describe("exam builder: clear and undo", () => {
  it("empties the tray and restores the same order", () => {
    const base = run(pick("c", "a", "b"));
    const cleared = run([{ type: "clearExams" }], base);
    expect(cleared.examIds).toEqual([]);
    expect(run([{ type: "restoreExams", examIds: base.examIds }], cleared).examIds).toEqual(["c", "a", "b"]);
  });

  it("never restores more than the maximum or duplicates", () => {
    const ids = Array.from({ length: MAX_SESSION_EXAMS + 3 }, (_, i) => `e${i}`);
    const s = run([{ type: "restoreExams", examIds: [...ids, "e0"] }]);
    expect(s.examIds).toHaveLength(MAX_SESSION_EXAMS);
  });
});

describe("exam builder: modules", () => {
  it("keeps chosen exams when their module chip is unselected", () => {
    const s = run([{ type: "toggleModule", moduleId: "cardio" }, ...pick("a"), { type: "toggleModule", moduleId: "cardio" }]);
    expect(s.moduleIds).toEqual([]);
    expect(s.examIds).toEqual(["a"]);
  });

  it("'Tous' clears the module filter", () => {
    const s = run([
      { type: "toggleModule", moduleId: "cardio" },
      { type: "toggleModule", moduleId: "pneumo" },
      { type: "allModules" },
    ]);
    expect(s.moduleIds).toEqual([]);
  });
});
