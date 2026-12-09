import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { can, canEditCase } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { plural } from "@/lib/format";
import type { CaseSave } from "@/lib/validations/admin/cases";
import { writeAudit } from "@/server/audit";
import { getExamOutline } from "@/server/admin/exams";
import { assertImageUrl } from "@/server/admin/images";
import { appendPlace, compactExam, lockExam, TX } from "@/server/admin/ordering";
import { editorExamFrom, type Actor } from "@/server/admin/questions";
import { assertCaseIn, assertExamIn } from "@/server/admin/scope";
import type { CaseEditorData, SaveCaseResult } from "@/types/admin-cases";

// Clinical cases (admin part 6): a statement, an optional image and questions in order,
// served to students as one block. Every service takes the faculty of the URL.

export const NOT_ALLOWED = "Tu n'as pas le droit de modifier les cas cliniques.";
export const NOT_YOUR_CASE = "Tu ne peux modifier que tes propres cas cliniques.";

function assertMayEdit(actor: Actor): void {
  if (!can(actor.role, "question.create")) throw new AdminError(NOT_ALLOWED);
}

/** Admins any case; sub admins the cases they created (`clinical_cases.created_by_id`). */
async function assertOwnCase(tx: Prisma.TransactionClient, actor: Actor, id: string): Promise<void> {
  const row = await tx.clinicalCase.findUniqueOrThrow({ where: { id }, select: { createdById: true } });
  if (!canEditCase(actor, row.createdById)) throw new AdminError(NOT_YOUR_CASE);
}

function snapshot(c: CaseSave) {
  return { statement: c.statement, imageUrl: c.imageUrl, imageAlt: c.imageAlt };
}

// ------------------------------------------------------------
// Read
// ------------------------------------------------------------

/** A new case of this exam (null when the exam isn't in this faculty). */
export async function getNewCaseEditor(actor: Actor, facultyId: string, examId: string): Promise<CaseEditorData | null> {
  const outline = await getExamOutline(facultyId, examId);
  if (!outline) return null;
  const cases = outline.items.filter((i) => i.kind === "case").length;
  return { exam: editorExamFrom(outline.exam), clinicalCase: null, nextNumber: cases + 1, canEdit: can(actor.role, "question.create") };
}

/** A case of this faculty with its questions in order (null when unknown, deleted or elsewhere). */
export async function getCaseEditor(actor: Actor, facultyId: string, caseId: string): Promise<CaseEditorData | null> {
  const row = await prisma.clinicalCase.findFirst({
    where: { id: caseId, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    select: { examId: true, statement: true, imageUrl: true, imageAlt: true, createdById: true, createdBy: { select: { name: true, email: true } } },
  });
  if (!row) return null;
  const outline = await getExamOutline(facultyId, row.examId);
  if (!outline) return null;

  let number = 0;
  let found: CaseEditorData["clinicalCase"] = null;
  let cases = 0;
  for (const item of outline.items) {
    if (item.kind === "question") {
      number++;
      continue;
    }
    cases++;
    const questions = item.questions.map((q) => ({ ...q, number: ++number }));
    if (item.id !== caseId) continue;
    found = {
      id: caseId,
      number: item.number,
      statement: row.statement,
      imageUrl: row.imageUrl,
      imageAlt: row.imageAlt,
      questions,
      published: questions.filter((q) => q.status === "PUBLISHED").length,
      drafts: questions.filter((q) => q.status === "DRAFT").length,
      // Full name, like the question editor's "Créée par …" (the outline chip is the short one)
      createdByName: row.createdBy ? (row.createdBy.name ?? row.createdBy.email) : null,
    };
  }
  if (!found) return null;
  return { exam: editorExamFrom(outline.exam), clinicalCase: found, nextNumber: cases + 1, canEdit: canEditCase(actor, row.createdById) };
}

// ------------------------------------------------------------
// Write
// ------------------------------------------------------------

/** A new case at the end of the exam. */
export async function createCase(actor: Actor, facultyId: string, examId: string, values: CaseSave): Promise<{ id: string }> {
  assertMayEdit(actor);
  assertImageUrl(facultyId, values.imageUrl, null);
  return prisma.$transaction(async (tx) => {
    await assertExamIn(tx, facultyId, examId);
    await lockExam(tx, examId);
    const position = await appendPlace(tx, examId);
    const created = await tx.clinicalCase.create({ data: { examId, position, ...values, createdById: actor.id }, select: { id: true } });
    await writeAudit(tx, { actorId: actor.id, facultyId, action: "CREATE", entityType: "clinical_case", entityId: created.id, after: { examId, position, ...snapshot(values) } });
    return created;
  }, TX);
}

/**
 * Statement and image. Refused ("stale") when the case changed since the form loaded it
 * (`expected`). `touchedPublished`: students already get this case.
 */
export async function updateCase(
  actor: Actor,
  facultyId: string,
  id: string,
  values: CaseSave,
  expected: { statement: string; imageUrl: string | null; imageAlt: string | null },
): Promise<SaveCaseResult> {
  assertMayEdit(actor);
  return prisma.$transaction(async (tx): Promise<SaveCaseResult> => {
    await assertCaseIn(tx, facultyId, id);
    await assertOwnCase(tx, actor, id);
    const before = await tx.clinicalCase.findUniqueOrThrow({ where: { id }, select: { statement: true, imageUrl: true, imageAlt: true } });
    assertImageUrl(facultyId, values.imageUrl, before.imageUrl);
    const claimed = await tx.clinicalCase.updateMany({ where: { id, deletedAt: null, ...expected }, data: values });
    if (claimed.count !== 1) return { ok: false, reason: "stale" };
    const published = await tx.question.count({ where: { clinicalCaseId: id, deletedAt: null, status: "PUBLISHED" } });
    await writeAudit(tx, { actorId: actor.id, facultyId, action: "UPDATE", entityType: "clinical_case", entityId: id, before, after: snapshot(values) });
    return { ok: true, id, touchedPublished: published > 0 };
  }, TX);
}

/**
 * Only a case without questions. When deleted questions still point to it (sessions show
 * them with their case) it is soft-deleted, else removed. The exam is renumbered.
 */
export async function deleteCase(actor: Actor, facultyId: string, id: string, now: Date = new Date()): Promise<{ examId: string }> {
  assertMayEdit(actor);
  return prisma.$transaction(async (tx) => {
    const { examId } = await assertCaseIn(tx, facultyId, id);
    await assertOwnCase(tx, actor, id);
    await lockExam(tx, examId);
    const live = await tx.question.count({ where: { clinicalCaseId: id, deletedAt: null } });
    if (live > 0) throw new AdminError(`Ce cas contient encore ${plural(live, "question")} : sors-les du cas ou supprime-les d'abord.`);
    const before = await tx.clinicalCase.findUniqueOrThrow({ where: { id }, select: { position: true, statement: true, imageUrl: true, imageAlt: true } });
    const deletedQuestions = await tx.question.count({ where: { clinicalCaseId: id } });
    if (deletedQuestions > 0) await tx.clinicalCase.update({ where: { id }, data: { deletedAt: now }, select: { id: true } });
    else await tx.clinicalCase.delete({ where: { id }, select: { id: true } });
    await compactExam(tx, examId);
    await writeAudit(tx, { actorId: actor.id, facultyId, action: "DELETE", entityType: "clinical_case", entityId: id, before: { examId, ...before } });
    return { examId };
  }, TX);
}
