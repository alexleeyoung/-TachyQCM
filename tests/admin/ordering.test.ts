import { describe, expect, it } from "vitest";

import { orderExamContent } from "@/lib/admin/exams";
import {
  blockNumber,
  caseOf,
  isCompact,
  layoutChanges,
  layoutFromSlots,
  moveQuestionToCase,
  moveTo,
  removeFromLayout,
  reorderBlocks,
  reorderInCase,
  type CurrentPositions,
  type ExamLayout,
} from "@/lib/admin/ordering";

// Exam: q1 (1), case c1 (2) with a, b, q2 (4: a gap at 3), case c2 (5) with d
const questions = [
  { id: "q1", position: 1, caseId: null },
  { id: "a", position: 1, caseId: "c1" },
  { id: "b", position: 3, caseId: "c1" },
  { id: "q2", position: 4, caseId: null },
  { id: "d", position: 1, caseId: "c2" },
];
const cases = [
  { id: "c1", position: 2 },
  { id: "c2", position: 5 },
];

function current(): CurrentPositions {
  return {
    questions: new Map(questions.map((q) => [q.id, { position: q.position, caseId: q.caseId }])),
    cases: new Map(cases.map((c) => [c.id, c.position])),
  };
}

const layout = (): ExamLayout => layoutFromSlots(orderExamContent(questions, cases));
const order = (l: ExamLayout) => l.blocks.map((b) => b.id).join(" ");

describe("layoutFromSlots", () => {
  it("follows the exam order, cases with their questions", () => {
    const l = layout();
    expect(order(l)).toBe("q1 c1 q2 c2");
    expect(l.caseQuestions).toEqual({ c1: ["a", "b"], c2: ["d"] });
    expect(blockNumber(l, { kind: "case", id: "c2" })).toBe(4);
    expect(caseOf(l, "b")).toBe("c1");
    expect(caseOf(l, "q1")).toBeNull();
  });
});

describe("moveTo", () => {
  it("moves and clamps", () => {
    expect(moveTo([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(moveTo([1, 2, 3], 2, -5)).toEqual([3, 1, 2]);
    expect(moveTo([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
    expect(moveTo([1, 2], 5, 0)).toEqual([1, 2]);
  });
});

describe("layoutChanges", () => {
  it("closes the gaps of the stored positions", () => {
    const changes = layoutChanges(layout(), current());
    // q2 4 → 3, c2 5 → 4, b 3 → 2 inside c1
    expect(changes.questions).toEqual([
      { id: "q2", position: 3, caseId: null },
      { id: "b", position: 2, caseId: "c1" },
    ]);
    expect(changes.cases).toEqual([{ id: "c2", position: 4 }]);
  });

  it("writes nothing when already compact", () => {
    const compact: CurrentPositions = {
      questions: new Map([
        ["q1", { position: 1, caseId: null }],
        ["a", { position: 1, caseId: "c1" }],
        ["b", { position: 2, caseId: "c1" }],
        ["q2", { position: 3, caseId: null }],
        ["d", { position: 1, caseId: "c2" }],
      ]),
      cases: new Map([
        ["c1", 2],
        ["c2", 4],
      ]),
    };
    expect(layoutChanges(layout(), compact)).toEqual({ questions: [], cases: [] });
  });
});

describe("reorderBlocks", () => {
  it("moves a whole case up (↑)", () => {
    const moved = reorderBlocks(layout(), { kind: "case", id: "c1" }, 1)!;
    expect(order(moved)).toBe("c1 q1 q2 c2");
    const changes = layoutChanges(moved, current());
    expect(changes.cases).toContainEqual({ id: "c1", position: 1 });
    expect(changes.questions).toContainEqual({ id: "q1", position: 2, caseId: null });
    // the case's questions keep their case
    expect(moved.caseQuestions.c1).toEqual(["a", "b"]);
  });

  it("'Déplacer en position…' clamps to the exam", () => {
    expect(order(reorderBlocks(layout(), { kind: "question", id: "q1" }, 99)!)).toBe("c1 q2 c2 q1");
    expect(order(reorderBlocks(layout(), { kind: "question", id: "q2" }, 0)!)).toBe("q2 q1 c1 c2");
  });

  it("refuses a block that isn't in the exam", () => {
    expect(reorderBlocks(layout(), { kind: "question", id: "a" }, 1)).toBeNull();
    expect(reorderBlocks(layout(), { kind: "case", id: "zz" }, 1)).toBeNull();
  });
});

describe("reorderInCase", () => {
  it("moves inside the case only", () => {
    const moved = reorderInCase(layout(), "c1", "b", 1)!;
    expect(moved.caseQuestions.c1).toEqual(["b", "a"]);
    expect(order(moved)).toBe("q1 c1 q2 c2");
    expect(reorderInCase(layout(), "c2", "a", 1)).toBeNull();
  });
});

describe("moveQuestionToCase", () => {
  it("puts a standalone question at the end of a case", () => {
    const moved = moveQuestionToCase(layout(), "q2", "c1")!;
    expect(order(moved)).toBe("q1 c1 c2");
    expect(moved.caseQuestions.c1).toEqual(["a", "b", "q2"]);
    const changes = layoutChanges(moved, current());
    expect(changes.questions).toContainEqual({ id: "q2", position: 3, caseId: "c1" });
    expect(changes.cases).toContainEqual({ id: "c2", position: 3 });
  });

  it("moves across cases", () => {
    const moved = moveQuestionToCase(layout(), "a", "c2")!;
    expect(moved.caseQuestions).toEqual({ c1: ["b"], c2: ["d", "a"] });
    const changes = layoutChanges(moved, current());
    expect(changes.questions).toContainEqual({ id: "a", position: 2, caseId: "c2" });
    expect(changes.questions).toContainEqual({ id: "b", position: 1, caseId: "c1" });
  });

  it("'Sortir du cas' places it right after its case", () => {
    const moved = moveQuestionToCase(layout(), "a", null)!;
    expect(order(moved)).toBe("q1 c1 a q2 c2");
    expect(moved.caseQuestions.c1).toEqual(["b"]);
    expect(layoutChanges(moved, current()).questions).toContainEqual({ id: "a", position: 3, caseId: null });
  });

  it("refuses no-ops and unknown ids", () => {
    expect(moveQuestionToCase(layout(), "a", "c1")).toBeNull();
    expect(moveQuestionToCase(layout(), "q1", null)).toBeNull();
    expect(moveQuestionToCase(layout(), "zz", "c1")).toBeNull();
    expect(moveQuestionToCase(layout(), "q1", "zz")).toBeNull();
  });
});

describe("removeFromLayout", () => {
  it("removes a case with its questions, then renumbers", () => {
    const rest = removeFromLayout(layout(), { kind: "case", id: "c1" });
    expect(order(rest)).toBe("q1 q2 c2");
    expect(rest.caseQuestions.c1).toBeUndefined();
    expect(layoutChanges(rest, current()).questions).toContainEqual({ id: "q2", position: 2, caseId: null });
  });

  it("removes a question from its case", () => {
    expect(removeFromLayout(layout(), { kind: "question", id: "a" }).caseQuestions.c1).toEqual(["b"]);
  });
});

describe("isCompact", () => {
  it("detects gaps and repeats", () => {
    expect(isCompact([2, 1, 3])).toBe(true);
    expect(isCompact([])).toBe(true);
    expect(isCompact([1, 3])).toBe(false);
    expect(isCompact([1, 1, 2])).toBe(false);
  });
});
