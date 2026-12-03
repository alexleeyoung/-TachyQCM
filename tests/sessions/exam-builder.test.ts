import { describe, expect, it } from "vitest";

import {
  INITIAL_EXAM_BUILDER_STATE,
  examBuilderReducer,
  initialExamBuilderState,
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

const toggleModule = (value: string): ExamBuilderAction => ({ type: "toggleFilter", toggle: { key: "moduleIds", value } });

describe("exam builder: filters", () => {
  it("keeps chosen exams when their module chip is unselected", () => {
    const s = run([toggleModule("cardio"), ...pick("a"), toggleModule("cardio")]);
    expect(s.filters.moduleIds).toEqual([]);
    expect(s.examIds).toEqual(["a"]);
  });

  it("'Tous' clears the module filter only", () => {
    const s = run([
      toggleModule("cardio"),
      toggleModule("pneumo"),
      { type: "toggleFilter", toggle: { key: "years", value: 2024 } },
      { type: "clearFilter", key: "moduleIds" },
    ]);
    expect(s.filters.moduleIds).toEqual([]);
    expect(s.filters.years).toEqual([2024]);
  });

  it("'Tout effacer' clears filters and search but keeps the sort and the selection", () => {
    const s = run([
      ...pick("a"),
      toggleModule("cardio"),
      { type: "toggleFilter", toggle: { key: "periods", value: "P2" } },
      { type: "query", query: "oran" },
      { type: "sort", sort: "oldest" },
      { type: "clearFilters" },
    ]);
    expect(s.filters).toEqual(INITIAL_EXAM_BUILDER_STATE.filters);
    expect(s.query).toBe("");
    expect(s.sort).toBe("oldest");
    expect(s.examIds).toEqual(["a"]);
  });

  it("a one-tap fix removes one filter, or the search", () => {
    const base = run([
      { type: "toggleFilter", toggle: { key: "periods", value: "P2" } },
      { type: "toggleFilter", toggle: { key: "sourceKinds", value: "RESIDANAT" } },
      { type: "query", query: "oran" },
    ]);
    const noPeriod = run([{ type: "relax", key: "periods" }], base);
    expect(noPeriod.filters.periods).toEqual([]);
    expect(noPeriod.filters.sourceKinds).toEqual(["RESIDANAT"]);
    expect(noPeriod.query).toBe("oran");
    expect(run([{ type: "relax", key: "search" }], base).query).toBe("");
  });

  it("starts from the URL state", () => {
    const s = initialExamBuilderState({
      filters: { ...INITIAL_EXAM_BUILDER_STATE.filters, years: [2023] },
      sort: "period",
      query: "rattrapage",
      examIds: ["x"],
    });
    expect(s).toMatchObject({ sort: "period", query: "rattrapage", examIds: ["x"], timing: "PRACTICE", name: "" });
  });
});
