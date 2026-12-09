import "server-only";

import { cache } from "react";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { authorName } from "@/lib/admin/authors";
import { buildCoverage, excerpt, orderExamContent, pickCoverageKind, queryExams, type ExamTableState } from "@/lib/admin/exams";
import { SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";
import { prisma } from "@/lib/prisma";
import type { ExamFields, ExamKey } from "@/lib/validations/admin/exams";
import { writeAudit, writeAudits } from "@/server/audit";
import { assertModuleIn, NOT_IN_FACULTY } from "@/server/admin/scope";
import { CHANGED_MEANWHILE } from "@/server/admin/structure";
import type {
  AdminExamPage,
  AdminExamRow,
  ExamCoverage,
  ExamFormOptions,
  ExamOutline,
  ExamPreview,
  OutlineItem,
  OutlineQuestion,
  PreviewItem,
  PreviewQuestion,
} from "@/types/admin-exams";

type Tx = Prisma.TransactionClient;

const ORDER = [{ sortOrder: "asc" as const }, { name: "asc" as const }];

/** Prisma filter: an exam of this faculty (every read and write is scoped to the admin URL's faculty). */
function examInFaculty(facultyId: string) {
  return { module: { facultyYear: { facultyId } } };
}

// ------------------------------------------------------------
// Read
// ------------------------------------------------------------

type ExamRowRaw = Omit<AdminExamRow, "createdAt" | "assignee"> & {
  createdAt: Date;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeEmail: string | null;
  assignedAt: Date | null;
  assignmentDoneAt: Date | null;
};

function toExamRow({ assigneeId, assigneeName, assigneeEmail, assignedAt, assignmentDoneAt, ...r }: ExamRowRaw): AdminExamRow {
  return {
    ...r,
    createdAt: r.createdAt.toISOString(),
    assignee:
      assigneeId && assignedAt
        ? {
            id: assigneeId,
            name: authorName({ name: assigneeName, email: assigneeEmail ?? "" }),
            assignedAt: assignedAt.toISOString(),
            doneAt: assignmentDoneAt?.toISOString() ?? null,
          }
        : null,
  };
}

/**
 * Every exam (or the ones matching `where`) with its module, faculty year, kind, content
 * counts and assignee (T1), in one query. With `authorId`, also that author's live questions (`mine`).
 */
async function loadExamRows(where: Prisma.Sql = Prisma.empty, authorId?: string): Promise<AdminExamRow[]> {
  const mine = authorId
    ? Prisma.sql`, (SELECT COUNT(*) FROM questions mq WHERE mq.exam_id = e.id AND mq.deleted_at IS NULL AND mq.created_by_id = ${authorId})::int AS "mine"`
    : Prisma.empty;
  const rows = await prisma.$queryRaw<ExamRowRaw[]>`
    SELECT e.id,
           e.module_id AS "moduleId", m.name AS "moduleName",
           fy.id AS "facultyYearId", y.name AS "studyYearName", y.slug AS "studyYearSlug", y.sort_order AS "studyYearOrder",
           e.kind::text AS "kind",
           e.exam_year AS "examYear", e.period::text AS "period", e.is_free_sample AS "isFreeSample", e.created_at AS "createdAt",
           COALESCE(q.published, 0)::int AS "published",
           COALESCE(q.drafts, 0)::int AS "drafts",
           COALESCE(q.deleted, 0)::int AS "deleted",
           (SELECT COUNT(*) FROM clinical_cases cc WHERE cc.exam_id = e.id AND cc.deleted_at IS NULL)::int AS "cases",
           ea.user_id AS "assigneeId", au.name AS "assigneeName", au.email AS "assigneeEmail",
           ea.created_at AS "assignedAt", ea.done_at AS "assignmentDoneAt"
           ${mine}
    FROM exams e
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    JOIN study_years y ON y.id = fy.study_year_id
    LEFT JOIN exam_assignments ea ON ea.exam_id = e.id
    LEFT JOIN users au ON au.id = ea.user_id
    LEFT JOIN LATERAL (
      SELECT COUNT(*) FILTER (WHERE status = 'PUBLISHED' AND deleted_at IS NULL) AS published,
             COUNT(*) FILTER (WHERE status = 'DRAFT' AND deleted_at IS NULL) AS drafts,
             COUNT(*) FILTER (WHERE deleted_at IS NOT NULL) AS deleted
      FROM questions WHERE exam_id = e.id
    ) q ON true
    ${where}`;
  return rows.map(toExamRow);
}

/** Once per request and faculty (and author): the page summary and the table share it. */
const loadFacultyExamRows = cache((facultyId: string, authorId?: string) =>
  loadExamRows(Prisma.sql`WHERE fy.faculty_id = ${facultyId}`, authorId),
);

export interface ExamListAuthor {
  /** Adds each exam's "Mes qst" count (workspace). */
  authorId: string;
  /** "Mes examens": only exams where this author typed at least one live question. */
  mineOnly: boolean;
}

/** One faculty's exams, loaded once (a few thousand at most), then searched, filtered and paginated. */
export async function listExamsAdmin(facultyId: string, state: ExamTableState, author?: ExamListAuthor): Promise<AdminExamPage> {
  const rows = await loadFacultyExamRows(facultyId, author?.authorId);
  const page = queryExams(author?.mineOnly ? rows.filter((r) => (r.mine ?? 0) > 0) : rows, state);
  // "Mes examens" counts the exams of the whole faculty that hold the author's questions
  if (!author) return page;
  return {
    ...page,
    totalAll: rows.length, // "Aucun examen ne correspond" rather than "Aucun examen" while "Mes examens" is on
    mineAll: rows.filter((r) => (r.mine ?? 0) > 0).length,
    mineQuestions: rows.reduce((s, r) => s + (r.mine ?? 0), 0),
  };
}

/**
 * "Mes examens à saisir" (T1): the exams of this faculty assigned to this user, with their
 * own question counts; open ones first (oldest assignment first), then the done ones.
 */
export async function listAssignedExams(facultyId: string, userId: string): Promise<AdminExamRow[]> {
  const rows = await loadFacultyExamRows(facultyId, userId);
  const mine = rows.filter((r) => r.assignee?.id === userId);
  const rank = (r: AdminExamRow) => (r.assignee?.doneAt ? 1 : 0);
  return mine.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 0
        ? a.assignee!.assignedAt.localeCompare(b.assignee!.assignedAt)
        : b.assignee!.doneAt!.localeCompare(a.assignee!.doneAt!)) ||
      a.id.localeCompare(b.id),
  );
}

/** Every exam of this faculty with its counts (import page picker). */
export async function listFacultyExams(facultyId: string): Promise<AdminExamRow[]> {
  return loadFacultyExamRows(facultyId);
}

/** One exam of this faculty (null when unknown or in another faculty). */
export async function getExamRow(facultyId: string, id: string): Promise<AdminExamRow | null> {
  const [row] = await loadExamRows(Prisma.sql`WHERE e.id = ${id} AND fy.faculty_id = ${facultyId}`);
  return row ?? null;
}

export async function getExamFormOptions(facultyId: string): Promise<ExamFormOptions> {
  const [years, modules] = await Promise.all([
    prisma.facultyYear.findMany({
      where: { facultyId },
      orderBy: { studyYear: { sortOrder: "asc" } },
      select: { id: true, studyYear: { select: { name: true, slug: true } } },
    }),
    prisma.module.findMany({ where: { facultyYear: { facultyId } }, orderBy: ORDER, select: { id: true, name: true, facultyYearId: true } }),
  ]);
  return { years: years.map((y) => ({ id: y.id, name: y.studyYear.name, slug: y.studyYear.slug })), modules };
}

/**
 * Years × periods of one module for one exam kind (default: its kind with the
 * most exams). Unknown module: the first module that has exams, else the first one.
 */
export async function getExamCoverage(
  options: ExamFormOptions,
  moduleId: string | undefined,
  kind: SourceKind | undefined,
  now: Date = new Date(),
): Promise<ExamCoverage | null> {
  const known = options.modules.find((m) => m.id === moduleId);
  const chosen = known ?? (await firstModuleWithExams(options));
  if (!chosen) return null;

  const exams = await prisma.exam.findMany({
    where: { moduleId: chosen.id },
    select: {
      id: true,
      kind: true,
      examYear: true,
      period: true,
      _count: { select: { questions: { where: { deletedAt: null, status: "PUBLISHED" } } } },
      questions: { where: { deletedAt: null, status: "DRAFT" }, select: { id: true } },
      assignment: { select: { userId: true, createdAt: true, doneAt: true, user: { select: { name: true, email: true } } } },
    },
  });
  const rows = exams.map((e) => ({
    id: e.id,
    kind: e.kind,
    examYear: e.examYear,
    period: e.period,
    published: e._count.questions,
    drafts: e.questions.length,
    assignee: e.assignment
      ? {
          id: e.assignment.userId,
          name: authorName(e.assignment.user),
          assignedAt: e.assignment.createdAt.toISOString(),
          doneAt: e.assignment.doneAt?.toISOString() ?? null,
        }
      : null,
  }));

  const kinds = SOURCE_KINDS.map((k) => ({ kind: k, examsCount: rows.filter((e) => e.kind === k).length }));
  const chosenKind = kind ?? pickCoverageKind(rows);
  const year = options.years.find((y) => y.id === chosen.facultyYearId);

  return {
    module: { id: chosen.id, name: chosen.name, facultyYearId: chosen.facultyYearId, studyYearName: year?.name ?? "" },
    kinds,
    kind: chosenKind,
    grid: buildCoverage(rows, chosenKind, now),
  };
}

async function firstModuleWithExams(options: ExamFormOptions) {
  const moduleIds = options.modules.map((m) => m.id);
  const exam = await prisma.exam.findFirst({ where: { moduleId: { in: moduleIds } }, orderBy: { createdAt: "desc" }, select: { moduleId: true } });
  return options.modules.find((m) => m.id === exam?.moduleId) ?? options.modules[0];
}

// ------------------------------------------------------------
// Create / edit / delete
// ------------------------------------------------------------

/** The exam with this module, kind, year and period, if any (except `exceptId`). The module must be in this faculty. */
export async function findExamByKey(
  facultyId: string,
  key: ExamKey,
  exceptId?: string,
  tx: Tx | typeof prisma = prisma,
): Promise<string | null> {
  const { moduleId, kind, examYear, period } = key; // only the key, whatever the caller passes
  const found = await tx.exam.findUnique({
    where: { moduleId_kind_examYear_period: { moduleId, kind, examYear, period }, module: { facultyYear: { facultyId } } },
    select: { id: true },
  });
  return found && found.id !== exceptId ? found.id : null;
}

export type SaveExamResult = { ok: true; id: string } | { ok: false; existingId: string };

/**
 * The database refuses what the form missed: a duplicate (unique key, also when two
 * admins save at once) answers like the live check, a deleted module
 * (foreign key) gets a readable message.
 */
async function onDuplicate(error: unknown, facultyId: string, key: ExamKey, exceptId?: string): Promise<SaveExamResult> {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const existingId = await findExamByKey(facultyId, key, exceptId);
      if (existingId) return { ok: false, existingId };
    }
    if (error.code === "P2003") throw new AdminError("Le module n'existe plus. Recharge la page.");
  }
  throw error;
}

/** Interactive transactions of this file: the default 5 s is too short on a slow network. */
const TX = { timeout: 15_000 };

function keyOf(values: ExamFields): ExamKey {
  return { moduleId: values.moduleId, kind: values.kind, examYear: values.examYear, period: values.period };
}

export async function createExam(actorId: string, facultyId: string, values: ExamFields): Promise<SaveExamResult> {
  try {
    // The module must be in this faculty; then the unique key and the foreign keys do the checks (see onDuplicate)
    return await prisma.$transaction(async (tx): Promise<SaveExamResult> => {
      await assertModuleIn(tx, facultyId, values.moduleId);
      const created = await tx.exam.create({ data: values, select: { id: true } });
      await writeAudit(tx, { actorId, action: "CREATE", entityType: "exam", entityId: created.id, facultyId, after: values });
      return { ok: true, id: created.id };
    }, TX);
  } catch (error) {
    return onDuplicate(error, facultyId, keyOf(values));
  }
}

/**
 * Kind, year, period, free sample; the module only while the exam is empty
 * (its questions' courses belong to the module). Refused when the row no longer
 * has the values the form loaded.
 */
export async function updateExam(
  actorId: string,
  facultyId: string,
  id: string,
  values: ExamFields,
  expected: ExamFields,
): Promise<SaveExamResult> {
  try {
    return await prisma.$transaction(async (tx): Promise<SaveExamResult> => {
      const before = await tx.exam.findFirst({
        where: { id, ...examInFaculty(facultyId) },
        select: { moduleId: true, kind: true, examYear: true, period: true, isFreeSample: true },
      });
      if (!before) throw new AdminError(NOT_IN_FACULTY);
      if (values.moduleId !== before.moduleId) {
        await assertModuleIn(tx, facultyId, values.moduleId);
        const questions = await tx.question.count({ where: { examId: id } });
        const cases = await tx.clinicalCase.count({ where: { examId: id } });
        if (questions > 0 || cases > 0) throw new AdminError("Le module ne peut plus changer : l'examen a déjà des questions.");
      }
      const claimed = await tx.exam.updateMany({ where: { id, ...expected }, data: values });
      if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "exam", entityId: id, facultyId, before, after: values });
      return { ok: true, id };
    }, TX);
  } catch (error) {
    return onDuplicate(error, facultyId, keyOf(values), id);
  }
}

export interface ExamUsage {
  questions: number;
  cases: number;
  sessions: number;
}

export type DeleteExamResult = { ok: true } | ({ ok: false } & ExamUsage);

/** Only an exam nothing points to: no question (soft-deleted ones included: they live in sessions), no case, no session. */
export async function deleteExam(actorId: string, facultyId: string, id: string): Promise<DeleteExamResult> {
  return prisma.$transaction(async (tx) => {
    const exam = await tx.exam.findFirst({
      where: { id, ...examInFaculty(facultyId) },
      select: { moduleId: true, kind: true, examYear: true, period: true, isFreeSample: true },
    });
    if (!exam) throw new AdminError(NOT_IN_FACULTY);
    // One at a time: an interactive transaction runs on a single connection
    const questions = await tx.question.count({ where: { examId: id } });
    const cases = await tx.clinicalCase.count({ where: { examId: id } });
    const sessions = await tx.sessionExam.count({ where: { examId: id } });
    if (questions > 0 || cases > 0 || sessions > 0) return { ok: false, questions, cases, sessions };
    await tx.exam.delete({ where: { id }, select: { id: true } });
    await writeAudit(tx, { actorId, action: "DELETE", entityType: "exam", entityId: id, facultyId, before: exam });
    return { ok: true };
  }, TX);
}

/**
 * Publishes every (non-deleted) draft of the exam, one `PUBLISH question` audit
 * row each, in one transaction. Refused when the number of drafts is no longer
 * the one the admin confirmed. The first publish also sets `Exam.publishedAt`
 * (students' "Nouveau à …" banner); later publishes keep it.
 */
export async function publishExamDrafts(
  actorId: string,
  facultyId: string,
  id: string,
  expectedCount: number,
  now: Date = new Date(),
): Promise<{ published: number }> {
  return prisma.$transaction(
    async (tx) => {
      const exam = await tx.exam.findFirst({ where: { id, ...examInFaculty(facultyId) }, select: { id: true } });
      if (!exam) throw new AdminError(NOT_IN_FACULTY);
      const drafts = await tx.question.findMany({ where: { examId: id, status: "DRAFT", deletedAt: null }, select: { id: true } });
      if (drafts.length !== expectedCount) throw new AdminError(CHANGED_MEANWHILE);
      const ids = drafts.map((q) => q.id);
      const updated = await tx.question.updateMany({
        where: { id: { in: ids }, status: "DRAFT", deletedAt: null },
        data: { status: "PUBLISHED", updatedById: actorId, reviewNote: null, reviewedById: actorId, reviewedAt: now },
      });
      if (updated.count !== ids.length) throw new AdminError(CHANGED_MEANWHILE);
      await tx.exam.updateMany({ where: { id, publishedAt: null }, data: { publishedAt: now } });
      await writeAudits(
        tx,
        ids.map((questionId) => ({
          actorId,
          action: "PUBLISH" as const,
          entityType: "question",
          entityId: questionId,
          facultyId,
          before: { status: "DRAFT" },
          after: { status: "PUBLISHED" },
        })),
      );
      return { published: ids.length };
    },
    { timeout: 20_000 },
  );
}

// ------------------------------------------------------------
// Exam page: outline and course coverage
// ------------------------------------------------------------

export async function getExamOutline(facultyId: string, id: string): Promise<ExamOutline | null> {
  const exam = await getExamRow(facultyId, id);
  if (!exam) return null;

  const [questions, cases, courses, sessionsCount] = await Promise.all([
    prisma.question.findMany({
      where: { examId: id, deletedAt: null },
      select: {
        id: true,
        position: true,
        questionType: true,
        statement: true,
        status: true,
        explanation: true,
        clinicalCaseId: true,
        createdById: true,
        createdBy: { select: { name: true, email: true } },
        course: { select: { id: true, name: true } },
        _count: { select: { reports: { where: { status: "OPEN" } } } },
      },
    }),
    prisma.clinicalCase.findMany({
      where: { examId: id, deletedAt: null },
      select: { id: true, position: true, statement: true, imageUrl: true, createdById: true, createdBy: { select: { name: true, email: true } } },
    }),
    prisma.course.findMany({ where: { moduleId: exam.moduleId }, orderBy: ORDER, select: { id: true, name: true } }),
    prisma.sessionExam.count({ where: { examId: id } }),
  ]);

  const rows = questions.map((q) => ({
    id: q.id,
    position: q.position,
    caseId: q.clinicalCaseId,
    outline: {
      id: q.id,
      position: q.position,
      type: q.questionType,
      excerpt: excerpt(q.statement),
      courseName: q.course.name,
      status: q.status,
      noExplanation: !q.explanation?.trim(),
      openReports: q._count.reports,
      createdById: q.createdById,
      authorName: q.createdBy ? authorName(q.createdBy) : null,
    } satisfies OutlineQuestion,
  }));

  const items: OutlineItem[] = orderExamContent(rows, cases).map((slot) =>
    slot.kind === "question"
      ? { kind: "question", question: slot.question.outline }
      : {
          kind: "case",
          id: slot.case.id,
          number: slot.number,
          position: slot.case.position,
          excerpt: excerpt(slot.case.statement),
          hasImage: slot.case.imageUrl !== null,
          questions: slot.questions.map((q) => q.outline),
          createdById: slot.case.createdById,
          authorName: slot.case.createdBy ? authorName(slot.case.createdBy) : null,
        },
  );

  const perCourse = new Map<string, number>();
  for (const q of questions) perCourse.set(q.course.id, (perCourse.get(q.course.id) ?? 0) + 1);

  return {
    exam,
    items,
    courses: courses.map((c) => ({ ...c, count: perCourse.get(c.id) ?? 0 })),
    sessionsCount,
  };
}

// ------------------------------------------------------------
// Student preview: what the player shows, never the answers
// ------------------------------------------------------------

export async function getExamPreview(facultyId: string, id: string): Promise<ExamPreview | null> {
  const exam = await getExamRow(facultyId, id);
  if (!exam) return null;

  const [questions, cases] = await Promise.all([
    prisma.question.findMany({
      where: { examId: id, deletedAt: null },
      select: {
        id: true,
        position: true,
        questionType: true,
        statement: true,
        imageUrl: true,
        imageAlt: true,
        status: true,
        clinicalCaseId: true,
        course: { select: { name: true } },
        // Label and text only: never isCorrect, explanation or answerText
        options: { orderBy: { label: "asc" }, select: { label: true, text: true } },
      },
    }),
    prisma.clinicalCase.findMany({ where: { examId: id, deletedAt: null }, select: { id: true, position: true, statement: true, imageUrl: true, imageAlt: true } }),
  ]);

  let number = 0;
  const toPreview = (q: (typeof questions)[number]): PreviewQuestion => ({
    id: q.id,
    number: ++number,
    type: q.questionType,
    statement: q.statement,
    imageUrl: q.imageUrl,
    imageAlt: q.imageAlt,
    courseName: q.course.name,
    status: q.status,
    options: q.options,
  });

  const rows = questions.map((q) => ({ id: q.id, position: q.position, caseId: q.clinicalCaseId, q }));
  const items: PreviewItem[] = orderExamContent(rows, cases).map((slot) =>
    slot.kind === "question"
      ? { kind: "question", question: toPreview(slot.question.q) }
      : {
          kind: "case",
          id: slot.case.id,
          number: slot.number,
          statement: slot.case.statement,
          imageUrl: slot.case.imageUrl,
          imageAlt: slot.case.imageAlt,
          questions: slot.questions.map((r) => toPreview(r.q)),
        },
  );
  return { exam, items };
}
