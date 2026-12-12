import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { examAdminLabel, excerpt, orderExamContent } from "@/lib/admin/exams";
import { isReadyForReview, readyAfterSave } from "@/lib/admin/question-bank";
import { correctionChanged, formFromSaved, type EditorQuestionType, type SavedOption } from "@/lib/admin/question-form";
import type { Role } from "@/lib/auth/roles";
import { can, canEditCase, canEditQuestion } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { examLabel } from "@/lib/sessions/exams";
import type { QuestionSave } from "@/lib/validations/admin/question";
import { writeAudit, type AuditEntry } from "@/server/audit";
import { getExamRow } from "@/server/admin/exams";
import { assertImageUrl } from "@/server/admin/images";
import { getStaffComments } from "@/server/admin/question-comments";
import { appendPlace, compactExam, lockExam } from "@/server/admin/ordering";
import { assertCaseIn, assertExamIn, assertQuestionIn, NOT_IN_FACULTY } from "@/server/admin/scope";
import type { EditorCase } from "@/types/admin-cases";
import type { AdminExamRow } from "@/types/admin-exams";
import type { EditorCourse, EditorExam, QuestionEditorData, SaveQuestionResult, SimilarQuestion } from "@/types/admin-questions";

type Tx = Prisma.TransactionClient;

export interface Actor {
  id: string;
  role: Role;
}

/** Interactive transactions of this file: the default 5 s is too short on a slow network. */
const TX = { timeout: 15_000 };

export const NOT_YOURS = "Tu ne peux modifier que tes propres questions.";
export const NOT_YOUR_CASE_QUESTIONS = "Tu ne peux ajouter des questions qu'à tes propres cas cliniques.";
export const COURSE_OUTSIDE_MODULE = "Ce cours n'appartient pas au module de l'examen.";

/** Below this, the duplicate search doesn't run (too short to compare). */
export const SIMILAR_MIN_LENGTH = 30;
export const SIMILAR_THRESHOLD = 0.5;

// ------------------------------------------------------------
// Read: what the editor needs
// ------------------------------------------------------------

async function loadEditorExam(facultyId: string, examId: string): Promise<EditorExam | null> {
  const exam = await getExamRow(facultyId, examId);
  return exam ? editorExamFrom(exam) : null;
}

export function editorExamFrom(exam: AdminExamRow): EditorExam {
  return {
    id: exam.id,
    moduleId: exam.moduleId,
    moduleName: exam.moduleName,
    studyYearName: exam.studyYearName,
    adminLabel: examAdminLabel(exam),
    studentLabel: examLabel(exam),
    questionsCount: exam.published + exam.drafts,
  };
}

/** The module's courses, most used first (then the module's order). */
async function loadModuleCourses(moduleId: string): Promise<EditorCourse[]> {
  const courses = await prisma.course.findMany({
    where: { moduleId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, _count: { select: { questions: { where: { deletedAt: null } } } } },
  });
  return courses
    .map((c) => ({ id: c.id, name: c.name, questionsCount: c._count.questions }))
    .sort((a, b) => b.questionsCount - a.questionsCount); // stable: ties keep the module's order
}

interface ExamOrder {
  /** Question ids in the order students get them. */
  ids: string[];
  /** Case number of each case question. */
  caseNumber: Map<string, number>;
  /** Each live case: its number and its question ids in order. */
  cases: Map<string, { number: number; questionIds: string[]; statuses: string[]; nextNumber: number }>;
}

async function loadExamOrder(examId: string): Promise<ExamOrder> {
  const [questions, cases] = await Promise.all([
    prisma.question.findMany({ where: { examId, deletedAt: null }, select: { id: true, position: true, clinicalCaseId: true, status: true } }),
    prisma.clinicalCase.findMany({ where: { examId, deletedAt: null }, select: { id: true, position: true } }),
  ]);
  const rows = questions.map((q) => ({ id: q.id, position: q.position, caseId: q.clinicalCaseId, status: q.status }));
  const order: ExamOrder = { ids: [], caseNumber: new Map(), cases: new Map() };
  for (const slot of orderExamContent(rows, cases)) {
    if (slot.kind === "question") {
      order.ids.push(slot.question.id);
      continue;
    }
    for (const q of slot.questions) {
      order.ids.push(q.id);
      order.caseNumber.set(q.id, slot.number);
    }
    order.cases.set(slot.case.id, {
      number: slot.number,
      questionIds: slot.questions.map((q) => q.id),
      statuses: slot.questions.map((q) => q.status),
      nextNumber: order.ids.length + 1,
    });
  }
  return order;
}

/** The case a question is typed into, as the editor shows it above the form. */
async function loadEditorCase(caseId: string, order: ExamOrder): Promise<EditorCase | null> {
  const inOrder = order.cases.get(caseId);
  if (!inOrder) return null;
  const row = await prisma.clinicalCase.findUnique({ where: { id: caseId }, select: { statement: true, imageUrl: true, imageAlt: true } });
  if (!row) return null;
  return {
    id: caseId,
    number: inOrder.number,
    ...row,
    questionsCount: inOrder.questionIds.length,
    nextNumber: inOrder.nextNumber,
    mixed: inOrder.statuses.includes("PUBLISHED") && inOrder.statuses.includes("DRAFT"),
  };
}

function permissionsOf(actor: Actor) {
  return { canPublish: can(actor.role, "question.publish"), canCreateCourse: can(actor.role, "structure.manage") };
}

/**
 * A new question in this exam, or at the end of one of its cases (null when the exam or
 * the case isn't in this faculty).
 */
export async function getNewQuestionEditor(actor: Actor, facultyId: string, examId: string, caseId: string | null = null): Promise<QuestionEditorData | null> {
  const [exam, order] = await Promise.all([loadEditorExam(facultyId, examId), caseId ? loadExamOrder(examId) : null]);
  if (!exam) return null;
  const clinicalCase = caseId && order ? await loadEditorCase(caseId, order) : null;
  if (caseId && !clinicalCase) return null;
  const [courses, caseRow] = await Promise.all([
    loadModuleCourses(exam.moduleId),
    caseId ? prisma.clinicalCase.findUnique({ where: { id: caseId }, select: { createdById: true } }) : null,
  ]);
  const canEdit = can(actor.role, "question.create") && (caseRow === null || canEditCase(actor, caseRow.createdById));
  return { exam, courses, question: null, clinicalCase, canEdit, ...permissionsOf(actor) };
}

/** The exam an existing case belongs to (null when the case isn't in this faculty). */
export async function findCaseExamId(facultyId: string, caseId: string): Promise<string | null> {
  const row = await prisma.clinicalCase.findFirst({
    where: { id: caseId, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    select: { examId: true },
  });
  return row?.examId ?? null;
}

/** An existing question of this faculty (null when unknown, soft-deleted or elsewhere). */
export async function getQuestionForEdit(actor: Actor, facultyId: string, id: string): Promise<QuestionEditorData | null> {
  const q = await prisma.question.findFirst({
    where: { id, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    select: {
      id: true,
      examId: true,
      courseId: true,
      questionType: true,
      statement: true,
      answerText: true,
      explanation: true,
      imageUrl: true,
      imageAlt: true,
      status: true,
      clinicalCaseId: true,
      createdById: true,
      updatedAt: true,
      reviewNote: true,
      reviewedAt: true,
      readyForReviewAt: true,
      reviewedBy: { select: { name: true, email: true } },
      createdBy: { select: { name: true, email: true, role: true } },
      options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
    },
  });
  if (!q) return null;

  const [exam, order, answersCount, sessions, comments] = await Promise.all([
    loadEditorExam(facultyId, q.examId),
    loadExamOrder(q.examId),
    prisma.sessionQuestion.count({ where: { questionId: id, answeredAt: { not: null } } }),
    prisma.sessionQuestion.count({ where: { questionId: id } }),
    getStaffComments(id),
  ]);
  if (!exam) return null;
  const [courses, clinicalCase] = await Promise.all([
    loadModuleCourses(exam.moduleId),
    q.clinicalCaseId ? loadEditorCase(q.clinicalCaseId, order) : null,
  ]);
  const index = order.ids.indexOf(id);
  // "Enregistrer et suivante" stays inside the case: its next question, else a new one in it
  const inCase = clinicalCase ? (order.cases.get(clinicalCase.id)?.questionIds ?? []) : null;
  const caseIndex = inCase ? inCase.indexOf(id) : -1;

  return {
    exam,
    courses,
    clinicalCase,
    question: {
      id: q.id,
      values: formFromSaved({ ...q, type: q.questionType }),
      status: q.status,
      number: index + 1,
      caseNumber: order.caseNumber.get(id) ?? null,
      numberInCase: inCase ? caseIndex + 1 : null,
      updatedAt: q.updatedAt.toISOString(),
      createdByName: q.createdBy?.name ?? q.createdBy?.email ?? null,
      answersCount,
      sessionsCount: sessions, // one row per session containing it
      nextQuestionId: inCase ? (inCase[caseIndex + 1] ?? null) : (order.ids[index + 1] ?? null),
      // Sent back by an admin: the editor's banner (the comment stays until its author saves)
      sentBack:
        q.status === "DRAFT" && q.reviewNote
          ? { note: q.reviewNote, byName: q.reviewedBy?.name ?? q.reviewedBy?.email ?? null, at: q.reviewedAt?.toISOString() ?? null }
          : null,
      ready: q.status === "DRAFT" && !q.reviewNote && isReadyForReview({ readyForReviewAt: q.readyForReviewAt, authorRole: q.createdBy?.role ?? null }),
      comments,
    },
    canEdit: canEditQuestion(actor, q.createdById),
    ...permissionsOf(actor),
  };
}

// ------------------------------------------------------------
// Write
// ------------------------------------------------------------

/** What the audit row stores: everything a student sees, correction included. */
function snapshot(q: {
  type: EditorQuestionType;
  courseId: string;
  statement: string;
  answerText: string | null;
  explanation: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  status: string;
  options: readonly SavedOption[];
}) {
  return {
    type: q.type,
    courseId: q.courseId,
    statement: q.statement,
    answerText: q.answerText,
    explanation: q.explanation,
    imageUrl: q.imageUrl,
    imageAlt: q.imageAlt,
    status: q.status,
    options: q.options.map((o) => ({ label: o.label, text: o.text, isCorrect: o.isCorrect })),
  };
}

async function assertCourseInModule(tx: Tx, courseId: string, moduleId: string): Promise<void> {
  const course = await tx.course.findFirst({ where: { id: courseId, moduleId }, select: { id: true } });
  if (!course) throw new AdminError(COURSE_OUTSIDE_MODULE);
}

/** The first published question of an exam marks it "Nouveau" for students (roadmap rule); later ones keep the date. */
async function markExamPublished(tx: Tx, examId: string, now: Date): Promise<void> {
  await tx.exam.updateMany({ where: { id: examId, publishedAt: null }, data: { publishedAt: now } });
}

function publishAudit(actorId: string, facultyId: string, questionId: string): AuditEntry {
  return { actorId, facultyId, action: "PUBLISH", entityType: "question", entityId: questionId, before: { status: "DRAFT" }, after: { status: "PUBLISHED" } };
}

/** The audit row of a draft sent to the review queue (editor or "Mes questions" bulk). */
export function readyAudit(actorId: string, facultyId: string, questionId: string): AuditEntry {
  return { actorId, facultyId, action: "UPDATE", entityType: "question", entityId: questionId, before: { readyForReview: false }, after: { readyForReview: true } };
}

/**
 * A question appended at the end of the exam, or at the end of one of its clinical cases
 * (`caseId`). Sub admins always create drafts; the course must belong to the exam's module
 * (a case's questions may use different courses of it).
 */
export async function createQuestion(
  actor: Actor,
  facultyId: string,
  examId: string,
  values: QuestionSave,
  now: Date = new Date(),
  caseId: string | null = null,
  sendToReview = false,
): Promise<SaveQuestionResult> {
  if (!can(actor.role, "question.create")) throw new AdminError(NOT_YOURS);
  assertImageUrl(facultyId, values.imageUrl, null);
  const status = can(actor.role, "question.publish") ? values.status : "DRAFT";
  // "Prête à relire": only a draft its author sends enters the review queue
  const ready = status === "DRAFT" && sendToReview;
  return prisma.$transaction(async (tx) => {
    await assertExamIn(tx, facultyId, examId);
    if (caseId) {
      if ((await assertCaseIn(tx, facultyId, caseId)).examId !== examId) throw new AdminError(NOT_IN_FACULTY);
      // A case's questions are added by its author (sub admins: their own cases only)
      const target = await tx.clinicalCase.findUniqueOrThrow({ where: { id: caseId }, select: { createdById: true } });
      if (!canEditCase(actor, target.createdById)) throw new AdminError(NOT_YOUR_CASE_QUESTIONS);
    }
    const exam = await tx.exam.findUniqueOrThrow({ where: { id: examId }, select: { moduleId: true } });
    await assertCourseInModule(tx, values.courseId, exam.moduleId);

    await lockExam(tx, examId);
    const position = await appendPlace(tx, examId, caseId);

    const created = await tx.question.create({
      data: {
        examId,
        clinicalCaseId: caseId,
        courseId: values.courseId,
        questionType: values.type,
        position,
        statement: values.statement,
        answerText: values.answerText,
        explanation: values.explanation,
        imageUrl: values.imageUrl,
        imageAlt: values.imageAlt,
        status,
        createdById: actor.id,
        updatedById: actor.id,
        readyForReviewAt: ready ? now : null,
        options: { create: values.options.map((o) => ({ label: o.label, text: o.text, isCorrect: o.isCorrect })) },
      },
      select: { id: true, updatedAt: true },
    });

    const published = status === "PUBLISHED";
    if (published) await markExamPublished(tx, examId, now);
    await writeAudit(tx, {
      actorId: actor.id,
      facultyId,
      action: "CREATE",
      entityType: "question",
      entityId: created.id,
      after: { examId, clinicalCaseId: caseId, position, ...snapshot({ ...values, status }) },
    });
    if (published) await writeAudit(tx, publishAudit(actor.id, facultyId, created.id));
    if (ready) await writeAudit(tx, readyAudit(actor.id, facultyId, created.id));
    return { ok: true, id: created.id, updatedAt: created.updatedAt.toISOString(), published, wasPublished: false, ready };
  }, TX);
}

/**
 * Saves an existing question. Refused when someone saved it after `expectedUpdatedAt`
 * (stale), or when the correction of an answered question changes without
 * `confirmCorrection` (past answers keep their grade: decision Q3). Sub admins keep the
 * status as it is and edit their own questions only.
 */
export async function updateQuestion(
  actor: Actor,
  facultyId: string,
  id: string,
  values: QuestionSave,
  expectedUpdatedAt: Date,
  confirmCorrection: boolean,
  now: Date = new Date(),
  sendToReview = false,
): Promise<SaveQuestionResult> {
  return prisma.$transaction(async (tx): Promise<SaveQuestionResult> => {
    const { examId, moduleId } = await assertQuestionIn(tx, facultyId, id);
    const before = await tx.question.findUniqueOrThrow({
      where: { id },
      select: {
        questionType: true,
        courseId: true,
        statement: true,
        answerText: true,
        explanation: true,
        imageUrl: true,
        imageAlt: true,
        status: true,
        createdById: true,
        updatedAt: true,
        reviewNote: true,
        readyForReviewAt: true,
        options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
      },
    });
    if (!canEditQuestion(actor, before.createdById)) throw new AdminError(NOT_YOURS);
    if (before.updatedAt.getTime() !== expectedUpdatedAt.getTime()) return { ok: false, reason: "stale" };
    await assertCourseInModule(tx, values.courseId, moduleId);
    assertImageUrl(facultyId, values.imageUrl, before.imageUrl);

    const status = can(actor.role, "question.publish") ? values.status : before.status;
    const changedCorrection = correctionChanged({ type: before.questionType, options: before.options }, values);
    if (changedCorrection && !confirmCorrection) {
      const answers = await tx.sessionQuestion.count({ where: { questionId: id, answeredAt: { not: null } } });
      if (answers > 0) return { ok: false, reason: "confirm-correction", answers };
    }

    const publishing = status === "PUBLISHED" && before.status !== "PUBLISHED";
    const wasSentBack = before.status === "DRAFT" && before.reviewNote !== null;
    // A draft keeps its place in the queue; sending it or fixing a sent-back one puts it there
    const readyForReviewAt =
      status === "DRAFT" ? readyAfterSave({ readyForReviewAt: before.readyForReviewAt, wasSentBack, sendToReview }, now) : before.readyForReviewAt;
    const claimed = await tx.question.updateMany({
      where: { id, updatedAt: before.updatedAt, deletedAt: null },
      data: {
        courseId: values.courseId,
        questionType: values.type,
        statement: values.statement,
        answerText: values.answerText,
        explanation: values.explanation,
        imageUrl: values.imageUrl,
        imageAlt: values.imageAlt,
        status,
        updatedById: actor.id,
        updatedAt: now,
        // Saving a sent-back question answers the comment: it goes back to the review queue (part 7)
        reviewNote: null,
        readyForReviewAt,
        ...(publishing ? { reviewedById: actor.id, reviewedAt: now } : {}),
        // Comments part 3: students' comments posted before it get "Avant la modification de la correction"
        ...(changedCorrection && before.status === "PUBLISHED" ? { correctionChangedAt: now } : {}),
      },
    });
    if (claimed.count !== 1) return { ok: false, reason: "stale" };
    // Options are identified by their label (answers store labels), so they are rewritten whole
    await tx.option.deleteMany({ where: { questionId: id } });
    if (values.options.length > 0) await tx.option.createMany({ data: values.options.map((o) => ({ questionId: id, ...o })) });

    const wasPublished = before.status === "PUBLISHED";
    const published = status === "PUBLISHED";
    if (published) await markExamPublished(tx, examId, now);
    await writeAudit(tx, {
      actorId: actor.id,
      facultyId,
      action: "UPDATE",
      entityType: "question",
      entityId: id,
      before: snapshot({ ...before, type: before.questionType }),
      after: snapshot({ ...values, status }),
    });
    if (published && !wasPublished) await writeAudit(tx, publishAudit(actor.id, facultyId, id));
    const sent = !published && before.readyForReviewAt === null && readyForReviewAt !== null;
    if (sent) await writeAudit(tx, readyAudit(actor.id, facultyId, id));
    return { ok: true, id, updatedAt: now.toISOString(), published, wasPublished, ready: readyForReviewAt !== null, wasSentBack };
  }, TX);
}

export interface DeleteQuestionResult {
  wasPublished: boolean;
  examId: string;
  /** The case it was in, when it was the case's last question ("Supprimer aussi le cas ?"). */
  emptiedCaseId: string | null;
}

/**
 * Soft delete: sessions that already contain it keep working (restore comes with the
 * trash, part 7). The exam (or its case) is renumbered so positions stay 1…n.
 */
export async function softDeleteQuestion(actor: Actor, facultyId: string, id: string, now: Date = new Date()): Promise<DeleteQuestionResult> {
  return prisma.$transaction(async (tx) => {
    const { examId } = await assertQuestionIn(tx, facultyId, id);
    const q = await tx.question.findUniqueOrThrow({
      where: { id },
      select: {
        questionType: true,
        courseId: true,
        statement: true,
        answerText: true,
        explanation: true,
        imageUrl: true,
        imageAlt: true,
        status: true,
        clinicalCaseId: true,
        createdById: true,
        options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
      },
    });
    if (!canEditQuestion(actor, q.createdById)) throw new AdminError(NOT_YOURS);
    await lockExam(tx, examId);
    const deleted = await tx.question.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: now, updatedById: actor.id } });
    if (deleted.count !== 1) throw new AdminError(NOT_IN_FACULTY);
    await compactExam(tx, examId);
    await writeAudit(tx, {
      actorId: actor.id,
      facultyId,
      action: "DELETE",
      entityType: "question",
      entityId: id,
      before: { clinicalCaseId: q.clinicalCaseId, ...snapshot({ ...q, type: q.questionType }) },
    });
    const left = q.clinicalCaseId ? await tx.question.count({ where: { clinicalCaseId: q.clinicalCaseId, deletedAt: null } }) : 1;
    return { wasPublished: q.status === "PUBLISHED", examId, emptiedCaseId: left === 0 ? q.clinicalCaseId : null };
  }, TX);
}

// ------------------------------------------------------------
// Duplicates (pg_trgm)
// ------------------------------------------------------------

/**
 * Up to 3 questions of the exam's module whose statement looks like this one
 * (`similarity > 0.5`). `%` lets Postgres use the trigram index; the module keeps
 * the search inside one faculty.
 */
export async function findSimilarQuestions(facultyId: string, examId: string, statement: string, exceptId?: string): Promise<SimilarQuestion[]> {
  const text = statement.trim();
  if (text.length < SIMILAR_MIN_LENGTH) return [];
  await assertExamIn(prisma, facultyId, examId);
  const rows = await prisma.$queryRaw<
    { id: string; statement: string; status: "DRAFT" | "PUBLISHED"; score: number; moduleName: string; examYear: number; period: string; kind: string }[]
  >`
    SELECT q.id, q.statement, q.status::text AS status, similarity(q.statement, ${text})::float AS score,
           m.name AS "moduleName", e.exam_year AS "examYear", e.period::text AS period, e.kind::text AS kind
    FROM questions q
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    WHERE e.module_id = (SELECT module_id FROM exams WHERE id = ${examId})
      AND q.deleted_at IS NULL
      AND q.id <> ${exceptId ?? ""}
      AND q.statement % ${text}
      AND similarity(q.statement, ${text}) > ${SIMILAR_THRESHOLD}
    ORDER BY score DESC
    LIMIT 3`;
  return rows.map((r) => ({
    id: r.id,
    excerpt: excerpt(r.statement, 160),
    examLabel: examLabel(r),
    status: r.status,
    score: r.score,
  }));
}
