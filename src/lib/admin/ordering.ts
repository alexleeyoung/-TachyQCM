// Exam ordering (admin part 6), pure: what the services write and the tests check.
//
// An exam is a list of blocks (a standalone question or a whole clinical case) sharing one
// position space (`Question.position` of standalone questions, `ClinicalCase.position`);
// the questions of a case have their own positions inside it. After any change every
// list is renumbered 1…n without gaps, and only the rows whose values change are written.

export type BlockKind = "question" | "case";

export interface BlockRef {
  kind: BlockKind;
  id: string;
}

export interface ExamLayout {
  /** Blocks in exam order. */
  blocks: BlockRef[];
  /** Question ids of each case, in their order inside it (every case of `blocks` has an entry). */
  caseQuestions: Record<string, string[]>;
}

export interface CurrentPositions {
  questions: ReadonlyMap<string, { position: number; caseId: string | null }>;
  cases: ReadonlyMap<string, number>;
}

export interface QuestionPlacement {
  id: string;
  position: number;
  caseId: string | null;
}

export interface LayoutChanges {
  questions: QuestionPlacement[];
  cases: { id: string; position: number }[];
}

const sameBlock = (a: BlockRef, b: BlockRef) => a.kind === b.kind && a.id === b.id;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** `list` with the item at `from` moved to index `to` (clamped to the list). */
export function moveTo<T>(list: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(clamp(to, 0, out.length), 0, item);
  return out;
}

/** Layout of an exam from its content in exam order (`orderExamContent`). */
export function layoutFromSlots(
  slots: readonly ({ kind: "question"; question: { id: string } } | { kind: "case"; case: { id: string }; questions: { id: string }[] })[],
): ExamLayout {
  const blocks: BlockRef[] = [];
  const caseQuestions: Record<string, string[]> = {};
  for (const slot of slots) {
    if (slot.kind === "question") blocks.push({ kind: "question", id: slot.question.id });
    else {
      blocks.push({ kind: "case", id: slot.case.id });
      caseQuestions[slot.case.id] = slot.questions.map((q) => q.id);
    }
  }
  return { blocks, caseQuestions };
}

/** 1-based place of a block in the exam (0 when absent). */
export function blockNumber(layout: ExamLayout, ref: BlockRef): number {
  return layout.blocks.findIndex((b) => sameBlock(b, ref)) + 1;
}

/** The case holding a question (null when standalone or absent). */
export function caseOf(layout: ExamLayout, questionId: string): string | null {
  for (const [caseId, ids] of Object.entries(layout.caseQuestions)) if (ids.includes(questionId)) return caseId;
  return null;
}

/** Move a block to place `to` (1-based, clamped); null when the block isn't in the exam. */
export function reorderBlocks(layout: ExamLayout, ref: BlockRef, to: number): ExamLayout | null {
  const from = layout.blocks.findIndex((b) => sameBlock(b, ref));
  if (from < 0) return null;
  return { ...layout, blocks: moveTo(layout.blocks, from, to - 1) };
}

/** Move a question of a case to place `to` inside it; null when it isn't in that case. */
export function reorderInCase(layout: ExamLayout, caseId: string, questionId: string, to: number): ExamLayout | null {
  const ids = layout.caseQuestions[caseId];
  const from = ids?.indexOf(questionId) ?? -1;
  if (!ids || from < 0) return null;
  return { ...layout, caseQuestions: { ...layout.caseQuestions, [caseId]: moveTo(ids, from, to - 1) } };
}

/** The layout without this question (standalone or in a case). */
function withoutQuestion(layout: ExamLayout, questionId: string): ExamLayout {
  const caseQuestions: Record<string, string[]> = {};
  for (const [caseId, ids] of Object.entries(layout.caseQuestions)) caseQuestions[caseId] = ids.filter((id) => id !== questionId);
  return { blocks: layout.blocks.filter((b) => !(b.kind === "question" && b.id === questionId)), caseQuestions };
}

/**
 * "Mettre dans un cas…": the question goes to the end of the case. "Sortir du cas"
 * (`caseId` null): it becomes a standalone question right after its case.
 * Null when the question or the case isn't in the exam, or nothing would change.
 */
export function moveQuestionToCase(layout: ExamLayout, questionId: string, caseId: string | null): ExamLayout | null {
  const fromCase = caseOf(layout, questionId);
  const standalone = layout.blocks.some((b) => b.kind === "question" && b.id === questionId);
  if (!fromCase && !standalone) return null;
  if (fromCase === caseId) return null;

  const rest = withoutQuestion(layout, questionId);
  if (caseId === null) {
    const at = rest.blocks.findIndex((b) => b.kind === "case" && b.id === fromCase);
    const blocks = [...rest.blocks];
    blocks.splice(at + 1, 0, { kind: "question", id: questionId });
    return { ...rest, blocks };
  }
  if (!rest.caseQuestions[caseId]) return null;
  return { ...rest, caseQuestions: { ...rest.caseQuestions, [caseId]: [...rest.caseQuestions[caseId], questionId] } };
}

/** The layout without a block (a case takes its questions with it) or without a question. */
export function removeFromLayout(layout: ExamLayout, ref: BlockRef): ExamLayout {
  if (ref.kind === "question") return withoutQuestion(layout, ref.id);
  const caseQuestions = { ...layout.caseQuestions };
  delete caseQuestions[ref.id];
  return { blocks: layout.blocks.filter((b) => !sameBlock(b, ref)), caseQuestions };
}

/**
 * Positions 1…n for the blocks and 1…k inside each case, compared with what is stored:
 * only the rows whose position (or case) changes.
 */
export function layoutChanges(layout: ExamLayout, current: CurrentPositions): LayoutChanges {
  const questions: QuestionPlacement[] = [];
  const cases: { id: string; position: number }[] = [];
  const place = (id: string, position: number, caseId: string | null) => {
    const now = current.questions.get(id);
    if (!now || now.position !== position || now.caseId !== caseId) questions.push({ id, position, caseId });
  };

  layout.blocks.forEach((block, i) => {
    if (block.kind === "question") place(block.id, i + 1, null);
    else if (current.cases.get(block.id) !== i + 1) cases.push({ id: block.id, position: i + 1 });
  });
  for (const [caseId, ids] of Object.entries(layout.caseQuestions)) ids.forEach((id, i) => place(id, i + 1, caseId));
  return { questions, cases };
}

/** Every position 1…n without gaps or repeats (blocks, and each case). */
export function isCompact(positions: readonly number[]): boolean {
  const sorted = [...positions].sort((a, b) => a - b);
  return sorted.every((p, i) => p === i + 1);
}
