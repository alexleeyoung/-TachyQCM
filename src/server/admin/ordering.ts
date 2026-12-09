import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { orderExamContent } from "@/lib/admin/exams";
import {
  layoutChanges,
  layoutFromSlots,
  moveQuestionToCase as planMoveToCase,
  removeFromLayout,
  reorderBlocks,
  reorderInCase,
  type BlockRef,
  type CurrentPositions,
  type ExamLayout,
  type LayoutChanges,
} from "@/lib/admin/ordering";
import { canEditCase, canEditQuestion } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { writeAudit, type AuditEntry } from "@/server/audit";
import { assertCaseIn, assertExamIn, assertQuestionIn, NOT_IN_FACULTY } from "@/server/admin/scope";
import type { Actor } from "@/server/admin/questions";

// Exam order (admin part 6). Every move locks the exam row, reads its live content, plans
// the new order with the pure rules of `src/lib/admin/ordering.ts` and writes only the rows
// whose position (or case) changes, so positions stay 1…n. Sessions already created keep
// their own `SessionQuestion.position`: nothing here touches them.

type Tx = Prisma.TransactionClient;

export const TX = { timeout: 20_000 };
export const NOT_YOURS_TO_MOVE = "Tu ne peux déplacer que tes questions.";

export interface MoveResult {
  /** The exam has published questions: students' caches must move. */
  touchedPublished: boolean;
}

export interface LoadedLayout {
  layout: ExamLayout;
  current: CurrentPositions;
  publishedCount: number;
}

/** Concurrent moves (and appends) of one exam wait for each other. */
export async function lockExam(tx: Tx, examId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM exams WHERE id = ${examId} FOR UPDATE`;
}

/** The exam's live content (deleted questions and cases are left out) in exam order. */
export async function loadLayout(tx: Tx | typeof prisma, examId: string): Promise<LoadedLayout> {
  const [questions, cases] = await Promise.all([
    tx.question.findMany({ where: { examId, deletedAt: null }, select: { id: true, position: true, clinicalCaseId: true, status: true } }),
    tx.clinicalCase.findMany({ where: { examId, deletedAt: null }, select: { id: true, position: true } }),
  ]);
  const rows = questions.map((q) => ({ id: q.id, position: q.position, caseId: q.clinicalCaseId }));
  return {
    layout: layoutFromSlots(orderExamContent(rows, cases)),
    current: {
      questions: new Map(rows.map((q) => [q.id, { position: q.position, caseId: q.caseId }])),
      cases: new Map(cases.map((c) => [c.id, c.position])),
    },
    publishedCount: questions.filter((q) => q.status === "PUBLISHED").length,
  };
}

/** One statement per table, whatever the number of rows (a slow network makes many updates time out). */
export async function applyChanges(tx: Tx, changes: LayoutChanges): Promise<void> {
  if (changes.questions.length > 0) {
    const values = changes.questions.map((q) => Prisma.sql`(${q.id}, ${q.position}::int, ${q.caseId}::text)`);
    await tx.$executeRaw`
      UPDATE questions AS q SET position = v.position, clinical_case_id = v.case_id
      FROM (VALUES ${Prisma.join(values)}) AS v(id, position, case_id)
      WHERE q.id = v.id`;
  }
  if (changes.cases.length > 0) {
    const values = changes.cases.map((c) => Prisma.sql`(${c.id}, ${c.position}::int)`);
    await tx.$executeRaw`
      UPDATE clinical_cases AS c SET position = v.position
      FROM (VALUES ${Prisma.join(values)}) AS v(id, position)
      WHERE c.id = v.id`;
  }
}

/** Writes a new layout and returns what changed. */
async function save(tx: Tx, next: ExamLayout, current: CurrentPositions): Promise<LayoutChanges> {
  const changes = layoutChanges(next, current);
  await applyChanges(tx, changes);
  return changes;
}

/** Closes the gaps left by a deleted question or case (no audit: nothing was moved by hand). */
export async function compactExam(tx: Tx, examId: string, without?: BlockRef): Promise<void> {
  const { layout, current } = await loadLayout(tx, examId);
  await save(tx, without ? removeFromLayout(layout, without) : layout, current);
}

/**
 * Place of a new block at the end of the exam (or of a question at the end of a case),
 * after closing any gap: the exam must be locked by the caller.
 */
export async function appendPlace(tx: Tx, examId: string, caseId: string | null = null): Promise<number> {
  const { layout, current } = await loadLayout(tx, examId);
  await save(tx, layout, current);
  if (caseId) {
    const ids = layout.caseQuestions[caseId];
    if (!ids) throw new AdminError(NOT_IN_FACULTY);
    return ids.length + 1;
  }
  return layout.blocks.length + 1;
}

function questionAudit(actorId: string, facultyId: string, id: string, current: CurrentPositions, changes: LayoutChanges): AuditEntry | null {
  const before = current.questions.get(id);
  const after = changes.questions.find((q) => q.id === id);
  if (!before || !after) return null;
  return {
    actorId,
    facultyId,
    action: "UPDATE",
    entityType: "question",
    entityId: id,
    before: { position: before.position, clinicalCaseId: before.caseId },
    after: { position: after.position, clinicalCaseId: after.caseId },
  };
}

/** Audit row of the moved item only (neighbours shifted by the renumbering are not logged). */
async function auditMove(tx: Tx, actorId: string, facultyId: string, ref: BlockRef, current: CurrentPositions, changes: LayoutChanges): Promise<void> {
  if (ref.kind === "question") {
    const entry = questionAudit(actorId, facultyId, ref.id, current, changes);
    if (entry) await writeAudit(tx, entry);
    return;
  }
  const after = changes.cases.find((c) => c.id === ref.id);
  if (!after) return;
  await writeAudit(tx, {
    actorId,
    facultyId,
    action: "UPDATE",
    entityType: "clinical_case",
    entityId: ref.id,
    before: { position: current.cases.get(ref.id) ?? null },
    after: { position: after.position },
  });
}

/** Author of a question or a case of this exam (undefined: not one of its live items). */
async function blockAuthor(tx: Tx, examId: string, block: BlockRef): Promise<string | null | undefined> {
  const row =
    block.kind === "question"
      ? await tx.question.findFirst({ where: { id: block.id, examId, deletedAt: null }, select: { createdById: true } })
      : await tx.clinicalCase.findFirst({ where: { id: block.id, examId, deletedAt: null }, select: { createdById: true } });
  return row ? row.createdById : undefined;
}

/** Sub admins move their own questions and cases only (admins any). */
async function assertMayMove(tx: Tx, actor: Actor, examId: string, block: BlockRef): Promise<void> {
  const author = await blockAuthor(tx, examId, block);
  if (author === undefined) throw new AdminError(NOT_IN_FACULTY);
  const allowed = block.kind === "question" ? canEditQuestion(actor, author) : canEditCase(actor, author);
  if (!allowed) throw new AdminError(NOT_YOURS_TO_MOVE);
}

/** ↑ / ↓ / "Déplacer en position…" of a standalone question or a whole case. */
export async function moveBlock(actor: Actor, facultyId: string, examId: string, block: BlockRef, to: number): Promise<MoveResult> {
  return prisma.$transaction(async (tx) => {
    await assertExamIn(tx, facultyId, examId);
    await assertMayMove(tx, actor, examId, block);
    await lockExam(tx, examId);
    const { layout, current, publishedCount } = await loadLayout(tx, examId);
    const next = reorderBlocks(layout, block, to);
    if (!next) throw new AdminError(NOT_IN_FACULTY);
    const changes = await save(tx, next, current);
    await auditMove(tx, actor.id, facultyId, block, current, changes);
    return { touchedPublished: publishedCount > 0 };
  }, TX);
}

/** ↑ / ↓ / "Déplacer en position…" of a question inside its case. */
export async function moveInCase(actor: Actor, facultyId: string, caseId: string, questionId: string, to: number): Promise<MoveResult> {
  return prisma.$transaction(async (tx) => {
    const { examId } = await assertCaseIn(tx, facultyId, caseId);
    // The order inside a case belongs to the case's author
    await assertMayMove(tx, actor, examId, { kind: "case", id: caseId });
    await lockExam(tx, examId);
    const { layout, current, publishedCount } = await loadLayout(tx, examId);
    const next = reorderInCase(layout, caseId, questionId, to);
    if (!next) throw new AdminError(NOT_IN_FACULTY);
    const changes = await save(tx, next, current);
    await auditMove(tx, actor.id, facultyId, { kind: "question", id: questionId }, current, changes);
    return { touchedPublished: publishedCount > 0 };
  }, TX);
}

/**
 * "Mettre dans un cas…" (end of the case) or "Sortir du cas" (`caseId` null: right after
 * its case). The case must be of the same exam; sub admins move their own questions only.
 */
export async function moveQuestionToCase(actor: Actor, facultyId: string, questionId: string, caseId: string | null): Promise<MoveResult> {
  return prisma.$transaction(async (tx) => {
    const { examId } = await assertQuestionIn(tx, facultyId, questionId);
    const q = await tx.question.findUniqueOrThrow({ where: { id: questionId }, select: { createdById: true } });
    if (!canEditQuestion(actor, q.createdById)) throw new AdminError(NOT_YOURS_TO_MOVE);
    if (caseId) {
      const target = await assertCaseIn(tx, facultyId, caseId);
      if (target.examId !== examId) throw new AdminError("Ce cas n'appartient pas à l'examen de la question.");
      await assertMayMove(tx, actor, examId, { kind: "case", id: caseId });
    }
    await lockExam(tx, examId);
    const { layout, current, publishedCount } = await loadLayout(tx, examId);
    const next = planMoveToCase(layout, questionId, caseId);
    if (!next) throw new AdminError(caseId ? "La question est déjà dans ce cas." : "La question n'est dans aucun cas.");
    const changes = await save(tx, next, current);
    await auditMove(tx, actor.id, facultyId, { kind: "question", id: questionId }, current, changes);
    return { touchedPublished: publishedCount > 0 };
  }, TX);
}
