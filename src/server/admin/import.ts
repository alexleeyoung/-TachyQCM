import "server-only";

import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { excerpt, orderExamContent } from "@/lib/admin/exams";
import { headerMessages } from "@/lib/admin/import/columns";
import type { ExportItem, ExportQuestion } from "@/lib/admin/import/export";
import { parseRows, type RawRow } from "@/lib/admin/import/parse";
import { canUndoImport } from "@/lib/admin/import/undo";
import { groupCases, hasError, summarize, validateRows, type CheckedRow, type CheckInput, type ImportQuestion } from "@/lib/admin/import/validate";
import { plural } from "@/lib/format";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { examLabel } from "@/lib/sessions/exams";
import { writeAudits, type AuditEntry } from "@/server/audit";
import { readImportFile } from "@/server/admin/import-file";
import { appendPlace, compactExam, lockExam } from "@/server/admin/ordering";
import { SIMILAR_MIN_LENGTH, SIMILAR_THRESHOLD, type Actor } from "@/server/admin/questions";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { listFacultyExams } from "@/server/admin/exams";
import type { CommitImportResult, ImportExamOption, ImportHistoryRow, ImportPreview, PreviewFileResult, UndoImportResult } from "@/types/admin-import";

// Bulk import (admin part 8). The file is read and every row checked on the server (pure
// rules of `src/lib/admin/import/`); the client only shows the result, edits cells and
// sends the rows back. Saving checks them again and refuses while any row has an error.

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

/** A whole exam in one transaction: generous on a slow network. */
const TX = { timeout: 45_000, maxWait: 15_000 };

export const NOT_ALLOWED = "Tu ne peux pas importer de questions.";
export const DRAFTS_ONLY = "Tes questions importées restent en brouillon : un admin les publie.";
export const NOT_YOUR_IMPORT = "Tu ne peux annuler que tes propres imports.";

/** Ids written by hand so one statement per table creates the whole import (cuid-like). */
function newId(): string {
  return `c${Date.now().toString(36)}${randomBytes(9).toString("hex")}`.slice(0, 25);
}

interface ImportExam {
  id: string;
  moduleId: string;
  moduleName: string;
}

/** The exam of this faculty with its module; refused when it is elsewhere. */
async function findExam(db: Db, facultyId: string, examId: string): Promise<ImportExam> {
  const exam = await db.exam.findFirst({
    where: { id: examId, module: { facultyYear: { facultyId } } },
    select: { id: true, moduleId: true, module: { select: { name: true } } },
  });
  if (!exam) throw new AdminError(NOT_IN_FACULTY);
  return { id: exam.id, moduleId: exam.moduleId, moduleName: exam.module.name };
}

async function moduleCourses(db: Db, moduleId: string) {
  return db.course.findMany({ where: { moduleId }, select: { id: true, name: true } });
}

/** Step ①: this faculty's exams by level, module, newest first. */
export async function listImportExams(facultyId: string): Promise<ImportExamOption[]> {
  const rows = await listFacultyExams(facultyId);
  return [...rows]
    .sort((a, b) => a.studyYearOrder - b.studyYearOrder || a.moduleName.localeCompare(b.moduleName, "fr") || b.examYear - a.examYear)
    .map((e) => ({
      id: e.id,
      label: examLabel(e),
      studyYearName: e.studyYearName,
      moduleId: e.moduleId,
      moduleName: e.moduleName,
      questionsCount: e.published + e.drafts,
    }));
}

// ------------------------------------------------------------
// Preview
// ------------------------------------------------------------

/**
 * Near-duplicates already in the module (pg_trgm, warning only): one statement for every
 * row, each row looking up its closest question with the trigram index.
 */
async function addSimilarWarnings(exam: ImportExam, rows: CheckedRow[]): Promise<void> {
  const targets = rows.filter((r) => !r.excluded && !hasError(r) && r.cells.enonce.length >= SIMILAR_MIN_LENGTH);
  if (targets.length === 0) return;
  const found = await prisma.$queryRaw<
    { i: number; statement: string; examId: string; moduleName: string; examYear: number; period: string; kind: string }[]
  >`
    SELECT t.i::int AS i, s.statement, s.exam_id AS "examId", s.module_name AS "moduleName", s.exam_year AS "examYear", s.period, s.kind
    FROM unnest(${targets.map((r) => r.cells.enonce)}::text[]) WITH ORDINALITY AS t(stmt, i)
    CROSS JOIN LATERAL (
      SELECT q.statement, q.exam_id, m.name AS module_name, e.exam_year, e.period::text AS period, e.kind::text AS kind
      FROM questions q
      JOIN exams e ON e.id = q.exam_id
      JOIN modules m ON m.id = e.module_id
      WHERE e.module_id = ${exam.moduleId}
        AND q.deleted_at IS NULL
        AND q.statement % t.stmt
        AND similarity(q.statement, t.stmt) > ${SIMILAR_THRESHOLD}
      ORDER BY similarity(q.statement, t.stmt) DESC
      LIMIT 1
    ) s`;
  for (const f of found) {
    const row = targets[f.i - 1];
    if (!row) continue;
    const where = f.examId === exam.id ? "déjà dans cet examen" : examLabel(f);
    row.issues.push({ level: "warning", column: "enonce", message: `Ressemble à une question existante (${where}) : « ${excerpt(f.statement, 90)} »` });
  }
}

async function check(facultyId: string, examId: string, rows: readonly CheckInput[]): Promise<ImportPreview> {
  const exam = await findExam(prisma, facultyId, examId);
  const courses = await moduleCourses(prisma, exam.moduleId);
  const checked = validateRows(rows, { moduleName: exam.moduleName, courses });
  await addSimilarWarnings(exam, checked);
  return {
    examId,
    moduleId: exam.moduleId,
    moduleName: exam.moduleName,
    courseNames: courses.map((c) => c.name).sort((a, b) => a.localeCompare(b, "fr")),
    rows: checked,
    summary: summarize(checked),
  };
}

/** Step ③ from a file: read, map the headers, check every row. */
export async function previewImport(facultyId: string, examId: string, fileName: string, bytes: Uint8Array): Promise<PreviewFileResult> {
  await findExam(prisma, facultyId, examId);
  const read = await readImportFile(fileName, bytes);
  if (!read.ok) return read;
  const parsed = parseRows(read.table);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const preview = await check(facultyId, examId, parsed.rows);
  return { ok: true, preview: { ...preview, fileName, headerMessages: headerMessages(parsed.header) } };
}

/** Step ③ again after a cell was fixed, a row excluded or a course created. */
export async function checkImportRows(facultyId: string, examId: string, rows: readonly CheckInput[]): Promise<ImportPreview> {
  return check(facultyId, examId, rows);
}

// ------------------------------------------------------------
// Commit
// ------------------------------------------------------------

export interface CommitInput {
  examId: string;
  fileName: string;
  /** The rows to import (excluded rows are not sent). */
  rows: readonly RawRow[];
  /** Rows the admin excluded (history only). */
  skipped: number;
  publish: boolean;
  /** Sub admins: drafts straight into the review queue. Admin drafts are always in it. */
  sendToReview?: boolean;
}

function questionSnapshot(q: ImportQuestion, status: string) {
  return {
    type: q.type,
    courseId: q.courseId,
    statement: q.statement,
    answerText: q.answerText,
    explanation: q.explanation,
    imageUrl: null,
    imageAlt: null,
    status,
    options: q.options.map((o) => ({ label: o.label, text: o.text, isCorrect: o.isCorrect })),
  };
}

/**
 * Cases, questions and options appended after the exam's last block, in one transaction:
 * nothing is saved when anything fails. Refused while a row has an error.
 * Sub admins (workspace part 4) import drafts only, owned by them (questions and cases).
 */
export async function commitImport(actor: Actor, facultyId: string, input: CommitInput, now: Date = new Date()): Promise<CommitImportResult> {
  if (!can(actor.role, "question.importOwn")) throw new AdminError(NOT_ALLOWED);
  if (input.publish && !(can(actor.role, "question.import") && can(actor.role, "question.publish"))) throw new AdminError(DRAFTS_ONLY);
  const publish = input.publish;
  const status = publish ? "PUBLISHED" : "DRAFT";
  // Admin drafts count as ready anyway (`isReadyForReview`); a sub admin chooses
  const sentToReview = !publish && !can(actor.role, "question.publish") && input.sendToReview === true;
  const readyForReviewAt = sentToReview ? now : null;

  return prisma.$transaction(async (tx) => {
    const exam = await findExam(tx, facultyId, input.examId);
    const checked = validateRows(input.rows, { moduleName: exam.moduleName, courses: await moduleCourses(tx, exam.moduleId) });
    const wrong = checked.filter(hasError).length;
    if (wrong > 0) throw new AdminError(`${plural(wrong, "ligne")} en erreur : corrige-les ou exclus-les avant d'importer.`);
    const blocks = groupCases(checked);
    if (blocks.length === 0) throw new AdminError("Aucune question à importer.");

    await lockExam(tx, exam.id);
    let place = await appendPlace(tx, exam.id);
    const cases: Prisma.ClinicalCaseCreateManyInput[] = [];
    const questions: (Prisma.QuestionCreateManyInput & { id: string })[] = [];
    const options: Prisma.OptionCreateManyInput[] = [];
    const audits: AuditEntry[] = [];

    const addQuestion = (q: ImportQuestion, position: number, caseId: string | null) => {
      const id = newId();
      questions.push({
        id,
        examId: exam.id,
        clinicalCaseId: caseId,
        courseId: q.courseId,
        questionType: q.type,
        position,
        statement: q.statement,
        answerText: q.answerText,
        explanation: q.explanation,
        status,
        createdById: actor.id,
        updatedById: actor.id,
        readyForReviewAt,
        createdAt: now,
        updatedAt: now,
      });
      for (const o of q.options) options.push({ questionId: id, label: o.label, text: o.text, isCorrect: o.isCorrect });
      audits.push({
        actorId: actor.id,
        facultyId,
        action: "CREATE",
        entityType: "question",
        entityId: id,
        after: { examId: exam.id, clinicalCaseId: caseId, position, ...questionSnapshot(q, status), ...(sentToReview ? { readyForReview: true } : {}) },
      });
      if (publish) {
        audits.push({ actorId: actor.id, facultyId, action: "PUBLISH", entityType: "question", entityId: id, before: { status: "DRAFT" }, after: { status: "PUBLISHED" } });
      }
    };

    for (const block of blocks) {
      if (block.kind === "question") {
        addQuestion(block.question, place++, null);
        continue;
      }
      const caseId = newId();
      const position = place++;
      cases.push({ id: caseId, examId: exam.id, position, statement: block.statement, createdById: actor.id });
      audits.push({ actorId: actor.id, facultyId, action: "CREATE", entityType: "clinical_case", entityId: caseId, after: { examId: exam.id, position, statement: block.statement, imageUrl: null, imageAlt: null } });
      block.questions.forEach((q, i) => addQuestion(q, i + 1, caseId));
    }

    if (cases.length > 0) await tx.clinicalCase.createMany({ data: cases });
    await tx.question.createMany({ data: questions });
    if (options.length > 0) await tx.option.createMany({ data: options });
    if (publish) await tx.exam.updateMany({ where: { id: exam.id, publishedAt: null }, data: { publishedAt: now } });

    const importId = newId();
    const questionIds = questions.map((q) => q.id);
    const caseIds = cases.map((c) => c.id as string);
    await tx.questionImport.create({
      data: {
        id: importId,
        examId: exam.id,
        fileName: input.fileName,
        questionsCount: questionIds.length,
        casesCount: caseIds.length,
        skippedCount: input.skipped,
        published: publish,
        questionIds,
        caseIds,
        createdById: actor.id,
        createdAt: now,
      },
      select: { id: true },
    });
    audits.push({
      actorId: actor.id,
      facultyId,
      action: "CREATE",
      entityType: "import",
      entityId: importId,
      after: {
        examId: exam.id,
        fileName: input.fileName,
        questions: questionIds.length,
        cases: caseIds.length,
        skipped: input.skipped,
        published: publish,
        ...(sentToReview ? { readyForReview: true } : {}),
        questionIds,
        caseIds,
      },
    });
    await writeAudits(tx, audits);
    return { importId, examId: exam.id, questions: questionIds.length, cases: caseIds.length, published: publish, sentToReview };
  }, TX);
}

// ------------------------------------------------------------
// Undo (24 h)
// ------------------------------------------------------------

/**
 * Soft-deletes everything the import created (questions, then its cases left without live
 * questions). Refused after 24 h, when already undone, or when a student answered one.
 * Sub admins undo their own imports only.
 */
export async function undoImport(actor: Actor, facultyId: string, importId: string, now: Date = new Date()): Promise<UndoImportResult> {
  if (!can(actor.role, "question.importOwn")) throw new AdminError(NOT_ALLOWED);
  return prisma.$transaction(async (tx) => {
    const imp = await tx.questionImport.findFirst({
      where: { id: importId, exam: { module: { facultyYear: { facultyId } } } },
      select: { examId: true, createdAt: true, undoneAt: true, questionIds: true, caseIds: true, createdById: true },
    });
    if (!imp) throw new AdminError(NOT_IN_FACULTY);
    if (!can(actor.role, "question.import") && imp.createdById !== actor.id) throw new AdminError(NOT_YOUR_IMPORT);
    if (imp.undoneAt) throw new AdminError("Cet import a déjà été annulé.");
    if (!canUndoImport(imp, now)) throw new AdminError("Plus de 24 h depuis l'import : supprime ses questions depuis la banque.");

    const answered = await tx.sessionQuestion.count({ where: { questionId: { in: imp.questionIds }, answeredAt: { not: null } } });
    if (answered > 0) {
      throw new AdminError(`Des étudiants ont déjà répondu (${plural(answered, "réponse")}) : supprime les questions une par une depuis la banque.`);
    }

    await lockExam(tx, imp.examId);
    const live = await tx.question.findMany({ where: { id: { in: imp.questionIds }, deletedAt: null }, select: { id: true, status: true } });
    await tx.question.updateMany({ where: { id: { in: live.map((q) => q.id) } }, data: { deletedAt: now, updatedById: actor.id } });

    // Its cases go too, unless questions typed (or moved) there since still live in them
    const keptCases = await tx.question.findMany({
      where: { clinicalCaseId: { in: imp.caseIds }, deletedAt: null },
      select: { clinicalCaseId: true },
      distinct: ["clinicalCaseId"],
    });
    const kept = new Set(keptCases.map((c) => c.clinicalCaseId));
    const emptied = imp.caseIds.filter((id) => !kept.has(id));
    if (emptied.length > 0) await tx.clinicalCase.updateMany({ where: { id: { in: emptied }, deletedAt: null }, data: { deletedAt: now } });
    await compactExam(tx, imp.examId);

    await tx.questionImport.update({ where: { id: importId }, data: { undoneAt: now, undoneById: actor.id }, select: { id: true } });
    await writeAudits(tx, [
      ...live.map((q): AuditEntry => ({ actorId: actor.id, facultyId, action: "DELETE", entityType: "question", entityId: q.id, before: { status: q.status, importId } })),
      ...emptied.map((id): AuditEntry => ({ actorId: actor.id, facultyId, action: "DELETE", entityType: "clinical_case", entityId: id, before: { importId } })),
      { actorId: actor.id, facultyId, action: "UPDATE", entityType: "import", entityId: importId, before: { undoneAt: null }, after: { undoneAt: now.toISOString(), questions: live.length, cases: emptied.length } },
    ]);
    return { questions: live.length, wasPublished: live.some((q) => q.status === "PUBLISHED") };
  }, TX);
}

// ------------------------------------------------------------
// History
// ------------------------------------------------------------

export const HISTORY_LIMIT = 50;

/** This faculty's latest imports, newest first; a sub admin's history passes `authorId`. */
export async function listImports(facultyId: string, now: Date = new Date(), scope: { authorId?: string } = {}): Promise<ImportHistoryRow[]> {
  const rows = await prisma.questionImport.findMany({
    where: { exam: { module: { facultyYear: { facultyId } } }, ...(scope.authorId ? { createdById: scope.authorId } : {}) },
    orderBy: { createdAt: "desc" },
    take: HISTORY_LIMIT,
    select: {
      id: true,
      createdAt: true,
      undoneAt: true,
      fileName: true,
      questionsCount: true,
      casesCount: true,
      skippedCount: true,
      published: true,
      exam: { select: { id: true, examYear: true, period: true, kind: true, module: { select: { name: true } } } },
      createdBy: { select: { name: true, email: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    undoneAt: r.undoneAt?.toISOString() ?? null,
    examId: r.exam.id,
    examLabel: examLabel({ moduleName: r.exam.module.name, examYear: r.exam.examYear, period: r.exam.period, kind: r.exam.kind }),
    fileName: r.fileName,
    questions: r.questionsCount,
    cases: r.casesCount,
    skipped: r.skippedCount,
    published: r.published,
    authorName: r.createdBy?.name ?? r.createdBy?.email ?? null,
    canUndo: canUndoImport(r, now),
  }));
}

// ------------------------------------------------------------
// Export (decision I6): the exam as rows of the import file
// ------------------------------------------------------------

/** The exam's live content in exam order, with answers (admin only), and its label. */
export async function getExamExport(facultyId: string, examId: string): Promise<{ label: string; items: ExportItem[] } | null> {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, module: { facultyYear: { facultyId } } },
    select: { examYear: true, period: true, kind: true, module: { select: { name: true } } },
  });
  if (!exam) return null;
  const [questions, cases] = await Promise.all([
    prisma.question.findMany({
      where: { examId, deletedAt: null },
      select: {
        id: true,
        position: true,
        clinicalCaseId: true,
        questionType: true,
        statement: true,
        answerText: true,
        explanation: true,
        course: { select: { name: true } },
        options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
      },
    }),
    prisma.clinicalCase.findMany({ where: { examId, deletedAt: null }, select: { id: true, position: true, statement: true } }),
  ]);
  const rows = questions.map((q) => ({
    id: q.id,
    position: q.position,
    caseId: q.clinicalCaseId,
    data: {
      type: q.questionType,
      courseName: q.course.name,
      statement: q.statement,
      options: q.options,
      answerText: q.answerText,
      explanation: q.explanation,
    } satisfies ExportQuestion,
  }));
  const items: ExportItem[] = orderExamContent(rows, cases).map((slot) =>
    slot.kind === "question"
      ? { kind: "question", question: slot.question.data }
      : { kind: "case", statement: slot.case.statement, questions: slot.questions.map((q) => q.data) },
  );
  const label = examLabel({ moduleName: exam.module.name, examYear: exam.examYear, period: exam.period, kind: exam.kind });
  return { label, items };
}
