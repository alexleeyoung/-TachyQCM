import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { examAdminLabel, excerpt, orderExamContent } from "@/lib/admin/exams";
import {
  algiersDayEnd,
  algiersDayStart,
  idQuery,
  likeContains,
  type BankListTab,
  type BankSort,
  type BankState,
  type BankType,
} from "@/lib/admin/question-bank";
import { formFromSaved } from "@/lib/admin/question-form";
import { pageWindow } from "@/lib/admin/table-url";
import { can, canEditQuestion } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { searchTerms } from "@/lib/sessions/exam-filters";
import { examLabel } from "@/lib/sessions/exams";
import { algiersDay } from "@/lib/streak";
import { writeAudit, writeAudits, type AuditEntry } from "@/server/audit";
import { appendPlace, compactExam, lockExam } from "@/server/admin/ordering";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { NOT_YOURS, readyAudit, SIMILAR_THRESHOLD, type Actor } from "@/server/admin/questions";
import type { BankCounts, BankOptions, EditorBankCounts, BankPage, BankRow, BulkResult, ReviewItem, ReviewQueue } from "@/types/admin-question-bank";

// Question bank, review queue and trash of one faculty (admin part 7). Every read starts
// from `fy.faculty_id = <faculty>`; every write first checks that all the ids it got
// belong to the faculty (one count, refused as a whole otherwise).

type Tx = Prisma.TransactionClient;

const TX = { timeout: 20_000 };

export const SOME_NOT_IN_FACULTY = "Certaines questions sont introuvables dans cette faculté (supprimées ou d'une autre faculté).";
export const COURSE_NOT_SHARED = "Ce cours n'appartient pas au module de toutes les questions choisies.";
export const ALREADY_REVIEWED = "Cette question a changé ou a déjà été traitée. La file a été mise à jour.";
export const NOT_DELETED = "Cette question n'est pas dans la corbeille.";

/** Questions loaded by the review queue at once (the count says how many wait in all). */
export const REVIEW_QUEUE_SIZE = 50;

// ------------------------------------------------------------
// Shared SQL
// ------------------------------------------------------------

/** Questions of the faculty, with their exam, module, level, course and author (`u`). */
const FROM = Prisma.sql`
  FROM questions q
  JOIN exams e ON e.id = q.exam_id
  JOIN modules m ON m.id = e.module_id
  JOIN faculty_years fy ON fy.id = m.faculty_year_id
  JOIN courses c ON c.id = q.course_id
  LEFT JOIN users u ON u.id = q.created_by_id`;

/** `isReadyForReview` in SQL (needs the author joined as `u`): sent by its author, or written by an admin / a deleted account. */
const READY = Prisma.sql`(q.ready_for_review_at IS NOT NULL OR u.id IS NULL OR u.role = 'ADMIN')`;

const AWAITING_REVIEW = Prisma.sql`q.deleted_at IS NULL AND q.status = 'DRAFT' AND q.review_note IS NULL AND ${READY}`;

const SENT_BACK = Prisma.sql`q.deleted_at IS NULL AND q.status = 'DRAFT' AND q.review_note IS NOT NULL`;

/** `isAwaitingReview` as a Prisma filter (review queue, faculty home counts). */
export function awaitingReviewWhere(facultyId: string) {
  return {
    deletedAt: null,
    status: "DRAFT" as const,
    reviewNote: null,
    exam: { module: { facultyYear: { facultyId } } },
    OR: [{ readyForReviewAt: { not: null } }, { createdById: null }, { createdBy: { role: "ADMIN" as const } }],
  };
}

function tabCondition(tab: BankListTab): Prisma.Sql {
  if (tab === "trash") return Prisma.sql`q.deleted_at IS NOT NULL`;
  if (tab === "review") return AWAITING_REVIEW;
  if (tab === "sentBack") return SENT_BACK;
  return Prisma.sql`q.deleted_at IS NULL`;
}

/** "Mes questions": every read is limited to one author, whatever the URL's filters say. */
export interface BankScope {
  authorId?: string;
}

/** Accent-insensitive: every word must appear in the statement or in one of the options. */
export function textCondition(q: string): Prisma.Sql | null {
  const id = idQuery(q);
  if (id) return Prisma.sql`(q.id = ${id} OR q.id LIKE ${likeContains(id).slice(1)})`;
  const terms = searchTerms(q);
  if (terms.length === 0) return null;
  return Prisma.join(
    terms.map((term) => {
      // The word goes through unaccent too: it also folds typography (– → -, œ → oe) on both sides
      const pattern = Prisma.sql`unaccent(${likeContains(term)})`;
      return Prisma.sql`(unaccent(lower(q.statement)) LIKE ${pattern}
        OR EXISTS (SELECT 1 FROM options o WHERE o.question_id = q.id AND unaccent(lower(o.text)) LIKE ${pattern}))`;
    }),
    " AND ",
  );
}

function typeCondition(types: string[]): Prisma.Sql {
  const parts = types.map((t) =>
    (t as BankType) === "CASE"
      ? Prisma.sql`q.clinical_case_id IS NOT NULL`
      : Prisma.sql`(q.clinical_case_id IS NULL AND q.question_type::text = ${t})`,
  );
  return Prisma.sql`(${Prisma.join(parts, " OR ")})`;
}

function statusCondition(statuses: string[]): Prisma.Sql {
  const parts = statuses.map((s) => {
    if (s === "published") return Prisma.sql`q.status = 'PUBLISHED'`;
    if (s === "draft") return Prisma.sql`(q.status = 'DRAFT' AND q.review_note IS NULL AND NOT ${READY})`;
    if (s === "review") return Prisma.sql`(q.status = 'DRAFT' AND q.review_note IS NULL AND ${READY})`;
    return Prisma.sql`(q.status = 'DRAFT' AND q.review_note IS NOT NULL)`;
  });
  return Prisma.sql`(${Prisma.join(parts, " OR ")})`;
}

const FLAG_SQL: Record<string, Prisma.Sql> = {
  noExplanation: Prisma.sql`(q.explanation IS NULL OR btrim(q.explanation) = '')`,
  image: Prisma.sql`q.image_url IS NOT NULL`,
  reported: Prisma.sql`EXISTS (SELECT 1 FROM question_reports r WHERE r.question_id = q.id AND r.status = 'OPEN')`,
};

/** Search and filters: OR inside a filter, AND between them; flags all must hold. A scoped author replaces the "Auteur" filter. */
function filterConditions(state: BankState, scope: BankScope = {}): Prisma.Sql[] {
  const f = state.filters;
  const where: Prisma.Sql[] = [];
  if (scope.authorId) where.push(Prisma.sql`q.created_by_id = ${scope.authorId}`);
  else if (f.author.length) where.push(Prisma.sql`q.created_by_id IN (${Prisma.join(f.author)})`);
  const text = textCondition(state.q);
  if (text) where.push(text);
  if (f.level.length) where.push(Prisma.sql`fy.id IN (${Prisma.join(f.level)})`);
  if (f.module.length) where.push(Prisma.sql`m.id IN (${Prisma.join(f.module)})`);
  if (f.course.length) where.push(Prisma.sql`c.id IN (${Prisma.join(f.course)})`);
  if (f.exam.length) where.push(Prisma.sql`e.id IN (${Prisma.join(f.exam)})`);
  if (f.kind.length) where.push(Prisma.sql`e.kind::text IN (${Prisma.join(f.kind)})`);
  if (f.type.length) where.push(typeCondition(f.type));
  if (f.status.length) where.push(statusCondition(f.status));
  for (const flag of f.flag) where.push(FLAG_SQL[flag]);
  const { createdFrom, createdTo, updatedFrom, updatedTo } = state.dates;
  if (createdFrom) where.push(Prisma.sql`q.created_at >= ${algiersDayStart(createdFrom)}`);
  if (createdTo) where.push(Prisma.sql`q.created_at < ${algiersDayEnd(createdTo)}`);
  if (updatedFrom) where.push(Prisma.sql`q.updated_at >= ${algiersDayStart(updatedFrom)}`);
  if (updatedTo) where.push(Prisma.sql`q.updated_at < ${algiersDayEnd(updatedTo)}`);
  return where;
}

const SORT_SQL: Record<BankSort, Prisma.Sql> = {
  updated: Prisma.sql`q.updated_at DESC, q.id`,
  created: Prisma.sql`q.created_at DESC, q.id`,
  oldest: Prisma.sql`q.created_at ASC, q.id`,
};

function orderFor(tab: BankListTab, sort: BankSort): Prisma.Sql {
  if (tab === "trash") return Prisma.sql`q.deleted_at DESC, q.id`;
  if (tab === "review") return SORT_SQL.oldest;
  // Sent back the longest ago first: they've waited for their author the longest
  if (tab === "sentBack") return Prisma.sql`q.reviewed_at ASC NULLS FIRST, q.id`;
  return SORT_SQL[sort];
}

// ------------------------------------------------------------
// Read: the bank
// ------------------------------------------------------------

type RawRow = {
  id: string;
  statement: string;
  type: BankRow["type"];
  inCase: boolean;
  status: BankRow["status"];
  reviewNote: string | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  ready: boolean;
  courseId: string;
  courseName: string;
  moduleId: string;
  moduleName: string;
  examId: string;
  examYear: number;
  period: string;
  authorName: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  deletedByName: string | null;
  noExplanation: boolean;
  hasImage: boolean;
  openReports: number;
  total: bigint;
};

async function queryPage(facultyId: string, tab: BankListTab, state: BankState, scope: BankScope, skip: number, take: number): Promise<RawRow[]> {
  const where = [Prisma.sql`fy.faculty_id = ${facultyId}`, tabCondition(tab), ...filterConditions(state, scope)];
  // Who deleted it: the latest DELETE audit row (bulk or editor), else the last editor
  const deletedBy =
    tab === "trash"
      ? Prisma.sql`(SELECT COALESCE(du.name, du.email) FROM users du WHERE du.id = COALESCE(
            (SELECT a.actor_id FROM audit_logs a WHERE a.entity_type = 'question' AND a.entity_id = q.id AND a.action = 'DELETE'
             ORDER BY a.created_at DESC LIMIT 1), q.updated_by_id))`
      : Prisma.sql`NULL`;
  return prisma.$queryRaw<RawRow[]>`
    SELECT q.id, q.statement, q.question_type::text AS "type", (q.clinical_case_id IS NOT NULL) AS "inCase",
           q.status::text AS "status", q.review_note AS "reviewNote",
           (SELECT COALESCE(ru.name, ru.email) FROM users ru WHERE ru.id = q.reviewed_by_id) AS "reviewedByName",
           q.reviewed_at AS "reviewedAt", ${READY} AS "ready",
           c.id AS "courseId", c.name AS "courseName", m.id AS "moduleId", m.name AS "moduleName",
           e.id AS "examId", e.exam_year AS "examYear", e.period::text AS "period",
           COALESCE(u.name, u.email) AS "authorName",
           q.created_at AS "createdAt", q.updated_at AS "updatedAt", q.deleted_at AS "deletedAt",
           ${deletedBy} AS "deletedByName",
           (q.explanation IS NULL OR btrim(q.explanation) = '') AS "noExplanation",
           (q.image_url IS NOT NULL) AS "hasImage",
           (SELECT COUNT(*) FROM question_reports r WHERE r.question_id = q.id AND r.status = 'OPEN')::int AS "openReports",
           COUNT(*) OVER () AS "total"
    ${FROM}
    WHERE ${Prisma.join(where, " AND ")}
    ORDER BY ${orderFor(tab, state.sort)}
    LIMIT ${take} OFFSET ${skip}`;
}

/** Page rows that have a look-alike in their module (same rule as the editor's warning). */
async function similarIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT q.id
    FROM questions q
    JOIN exams e ON e.id = q.exam_id
    WHERE q.id IN (${Prisma.join(ids)})
      AND length(q.statement) >= 30
      AND EXISTS (
        SELECT 1 FROM questions q2 JOIN exams e2 ON e2.id = q2.exam_id
        WHERE e2.module_id = e.module_id AND q2.id <> q.id AND q2.deleted_at IS NULL
          AND q2.statement % q.statement AND similarity(q2.statement, q.statement) > ${SIMILAR_THRESHOLD}
      )`;
  return new Set(rows.map((r) => r.id));
}

function toRow(r: RawRow, similar: Set<string>): BankRow {
  return {
    id: r.id,
    excerpt: excerpt(r.statement, 200),
    type: r.type,
    inCase: r.inCase,
    status: r.status,
    reviewNote: r.reviewNote,
    reviewedByName: r.reviewedByName,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    ready: r.ready,
    courseId: r.courseId,
    courseName: r.courseName,
    moduleId: r.moduleId,
    moduleName: r.moduleName,
    examId: r.examId,
    examLabel: examAdminLabel(r),
    authorName: r.authorName,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    noExplanation: r.noExplanation,
    hasImage: r.hasImage,
    openReports: r.openReports,
    hasSimilar: similar.has(r.id),
    deletedAt: r.deletedAt?.toISOString() ?? null,
    deletedByName: r.deletedByName,
  };
}

/**
 * One page of the faculty's questions for a tab: one SQL with the filters and the total
 * (`COUNT(*) OVER ()`), then the look-alike check for the page's rows only. A page past
 * the end is clamped to the last one. `scope.authorId`: "Mes questions" (one author only).
 */
export async function listQuestionsAdmin(facultyId: string, tab: BankListTab, state: BankState, scope: BankScope = {}): Promise<BankPage> {
  const skip = (state.page - 1) * state.size;
  let rows = await queryPage(facultyId, tab, state, scope, skip, state.size);
  let total = Number(rows[0]?.total ?? 0);
  if (rows.length === 0 && skip > 0) {
    const [probe] = await queryPage(facultyId, tab, state, scope, 0, 1);
    total = Number(probe?.total ?? 0);
    const last = pageWindow(total, state.page, state.size);
    rows = total > 0 ? await queryPage(facultyId, tab, state, scope, last.skip, state.size) : [];
  }
  const window = pageWindow(total, state.page, state.size);
  const similar = tab === "trash" ? new Set<string>() : await similarIds(rows.map((r) => r.id));
  return { rows: rows.map((r) => toRow(r, similar)), total, window };
}

/** Tab counts: live questions, drafts waiting for review, trash. */
export async function getBankCounts(facultyId: string): Promise<BankCounts> {
  const [row] = await prisma.$queryRaw<{ all: number; review: number; trash: number }[]>`
    SELECT COUNT(*) FILTER (WHERE q.deleted_at IS NULL)::int AS "all",
           COUNT(*) FILTER (WHERE ${AWAITING_REVIEW})::int AS "review",
           COUNT(*) FILTER (WHERE q.deleted_at IS NOT NULL)::int AS "trash"
    FROM questions q
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    LEFT JOIN users u ON u.id = q.created_by_id
    WHERE fy.faculty_id = ${facultyId}`;
  return row ?? { all: 0, review: 0, trash: 0 };
}

/** Tab counts of "Mes questions": one author's live, sent-back and deleted questions in the faculty. */
export async function getEditorBankCounts(facultyId: string, authorId: string): Promise<EditorBankCounts> {
  const [row] = await prisma.$queryRaw<EditorBankCounts[]>`
    SELECT COUNT(*) FILTER (WHERE q.deleted_at IS NULL)::int AS "all",
           COUNT(*) FILTER (WHERE ${SENT_BACK})::int AS "sentBack",
           COUNT(*) FILTER (WHERE q.deleted_at IS NOT NULL)::int AS "trash"
    FROM questions q
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    WHERE fy.faculty_id = ${facultyId} AND q.created_by_id = ${authorId}`;
  return row ?? { all: 0, sentBack: 0, trash: 0 };
}

/** Levels, modules, courses, exams and authors of the faculty, for the filters and the course dialog. */
export async function getBankOptions(facultyId: string): Promise<BankOptions> {
  const inFaculty = { facultyYear: { facultyId } };
  const [levels, modules, courses, exams, authors] = await Promise.all([
    prisma.facultyYear.findMany({
      where: { facultyId },
      orderBy: { studyYear: { sortOrder: "asc" } },
      select: { id: true, studyYear: { select: { name: true } } },
    }),
    prisma.module.findMany({
      where: inFaculty,
      orderBy: [{ facultyYear: { studyYear: { sortOrder: "asc" } } }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, facultyYearId: true, facultyYear: { select: { studyYear: { select: { slug: true } } } } },
    }),
    prisma.course.findMany({ where: { module: inFaculty }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, moduleId: true } }),
    prisma.exam.findMany({
      where: { module: inFaculty },
      orderBy: [{ examYear: "desc" }, { period: "asc" }],
      select: { id: true, moduleId: true, examYear: true, period: true, kind: true, module: { select: { name: true } } },
    }),
    prisma.user.findMany({
      where: { questionsCreated: { some: { exam: { module: inFaculty } } } },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, email: true },
    }),
  ]);
  return {
    levels: levels.map((l) => ({ value: l.id, label: l.studyYear.name })),
    modules: modules.map((m) => ({ value: m.id, label: `${m.name} · ${m.facultyYear.studyYear.slug.toUpperCase()}`, levelId: m.facultyYearId })),
    courses: courses.map((c) => ({ value: c.id, label: c.name, moduleId: c.moduleId })),
    exams: exams.map((e) => ({ value: e.id, label: examLabel({ moduleName: e.module.name, examYear: e.examYear, period: e.period, kind: e.kind }), moduleId: e.moduleId })),
    authors: authors.map((a) => ({ value: a.id, label: a.name ?? a.email })),
  };
}

// ------------------------------------------------------------
// Read: the review queue
// ------------------------------------------------------------

/** Number of each question in its exam, and its case's place, for every exam involved (2 queries). */
export async function examOrders(examIds: string[]) {
  const [questions, cases] = await Promise.all([
    prisma.question.findMany({ where: { examId: { in: examIds }, deletedAt: null }, select: { id: true, examId: true, position: true, clinicalCaseId: true } }),
    prisma.clinicalCase.findMany({
      where: { examId: { in: examIds }, deletedAt: null },
      select: { id: true, examId: true, position: true, statement: true, imageUrl: true, imageAlt: true },
    }),
  ]);
  const place = new Map<string, { number: number; total: number; caseNumber: number | null; index: number; caseSize: number }>();
  for (const examId of examIds) {
    const rows = questions.filter((q) => q.examId === examId).map((q) => ({ id: q.id, position: q.position, caseId: q.clinicalCaseId }));
    const slots = orderExamContent(rows, cases.filter((c) => c.examId === examId));
    let n = 0;
    for (const slot of slots) {
      if (slot.kind === "question") {
        place.set(slot.question.id, { number: ++n, total: rows.length, caseNumber: null, index: 0, caseSize: 0 });
        continue;
      }
      slot.questions.forEach((q, i) =>
        place.set(q.id, { number: ++n, total: rows.length, caseNumber: slot.number, index: i + 1, caseSize: slot.questions.length }),
      );
    }
  }
  return { place, cases: new Map(cases.map((c) => [c.id, c])) };
}

/**
 * The oldest drafts waiting for review (first 50), as students will see them with their
 * correction, the total waiting and what this admin reviewed today (Algiers day).
 */
export async function getReviewQueue(facultyId: string, actorId: string, now: Date = new Date()): Promise<ReviewQueue> {
  const where = awaitingReviewWhere(facultyId);
  const [total, reviewedToday, questions] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.count({
      where: { reviewedById: actorId, reviewedAt: { gte: algiersDayStart(algiersDay(now)) }, exam: { module: { facultyYear: { facultyId } } } },
    }),
    prisma.question.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: REVIEW_QUEUE_SIZE,
      select: {
        id: true,
        examId: true,
        clinicalCaseId: true,
        courseId: true,
        questionType: true,
        statement: true,
        answerText: true,
        explanation: true,
        imageUrl: true,
        imageAlt: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        createdBy: { select: { name: true, email: true } },
        course: { select: { name: true } },
        exam: { select: { examYear: true, period: true, kind: true, module: { select: { name: true } } } },
        options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
      },
    }),
  ]);
  const { place, cases } = await examOrders([...new Set(questions.map((q) => q.examId))]);

  const items = questions.map((q): ReviewItem => {
    const at = place.get(q.id) ?? { number: 1, total: 1, caseNumber: null, index: 0, caseSize: 0 };
    const kase = q.clinicalCaseId ? cases.get(q.clinicalCaseId) : undefined;
    const exam = { moduleName: q.exam.module.name, examYear: q.exam.examYear, period: q.exam.period, kind: q.exam.kind };
    return {
      id: q.id,
      values: formFromSaved({ ...q, type: q.questionType }),
      updatedAt: q.updatedAt.toISOString(),
      createdAt: q.createdAt.toISOString(),
      authorName: q.createdBy?.name ?? q.createdBy?.email ?? null,
      number: at.number,
      total: at.total,
      courseName: q.course.name,
      examAdminLabel: examAdminLabel(exam),
      examStudentLabel: examLabel(exam),
      examId: q.examId,
      clinicalCase:
        kase && at.caseNumber
          ? {
              id: kase.id,
              statement: kase.statement,
              imageUrl: kase.imageUrl,
              imageAlt: kase.imageAlt,
              info: { caseNumber: at.caseNumber, index: at.index, total: at.caseSize, first: true, last: at.index === at.caseSize },
            }
          : null,
    };
  });
  return { total, reviewedToday, items };
}

// ------------------------------------------------------------
// Write: shared checks
// ------------------------------------------------------------

interface TargetRow {
  id: string;
  examId: string;
  moduleId: string;
  status: "DRAFT" | "PUBLISHED";
  courseId: string;
  createdById: string | null;
  clinicalCaseId: string | null;
  position: number;
  reviewNote: string | null;
  readyForReviewAt: Date | null;
}

/**
 * Every id is a question of this faculty, live (or in the trash with `deleted`): one
 * query, the whole action refused otherwise. Rows come locked for the transaction.
 */
async function loadTargets(tx: Tx, facultyId: string, ids: readonly string[], deleted = false): Promise<TargetRow[]> {
  const rows = await tx.$queryRaw<TargetRow[]>`
    SELECT q.id, q.exam_id AS "examId", e.module_id AS "moduleId", q.status::text AS "status", q.course_id AS "courseId",
           q.created_by_id AS "createdById", q.clinical_case_id AS "clinicalCaseId", q.position,
           q.review_note AS "reviewNote", q.ready_for_review_at AS "readyForReviewAt"
    FROM questions q
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    WHERE fy.faculty_id = ${facultyId}
      AND q.id IN (${Prisma.join([...ids])})
      AND ${deleted ? Prisma.sql`q.deleted_at IS NOT NULL` : Prisma.sql`q.deleted_at IS NULL`}
    FOR UPDATE OF q`;
  if (rows.length !== ids.length) throw new AdminError(SOME_NOT_IN_FACULTY);
  return rows;
}

function assertCanEdit(actor: Actor, rows: readonly TargetRow[]): void {
  if (rows.some((r) => !canEditQuestion(actor, r.createdById))) throw new AdminError(NOT_YOURS);
}

function assertCanPublish(actor: Actor): void {
  if (!can(actor.role, "question.publish")) throw new AdminError("Seuls les administrateurs publient des questions.");
}

/** Exams of the questions, locked in a fixed order (two bulk actions never wait on each other in a cycle). */
async function lockExams(tx: Tx, examIds: Iterable<string>): Promise<string[]> {
  const sorted = [...new Set(examIds)].sort();
  for (const id of sorted) await lockExam(tx, id);
  return sorted;
}

/** Publishes drafts: reviewed now by the actor, comment cleared, exams marked "Nouveau" the first time. */
async function publishRows(tx: Tx, actor: Actor, facultyId: string, drafts: readonly TargetRow[], now: Date): Promise<void> {
  if (drafts.length === 0) return;
  await tx.question.updateMany({
    where: { id: { in: drafts.map((d) => d.id) } },
    data: { status: "PUBLISHED", reviewNote: null, reviewedById: actor.id, reviewedAt: now, updatedById: actor.id, updatedAt: now },
  });
  // Roadmap rule: the first published question of an exam sets its publishedAt, once
  await tx.exam.updateMany({ where: { id: { in: [...new Set(drafts.map((d) => d.examId))] }, publishedAt: null }, data: { publishedAt: now } });
  await writeAudits(
    tx,
    drafts.map((d): AuditEntry => ({
      actorId: actor.id,
      facultyId,
      action: "PUBLISH",
      entityType: "question",
      entityId: d.id,
      before: { status: "DRAFT" },
      after: { status: "PUBLISHED" },
    })),
  );
}

// ------------------------------------------------------------
// Write: bulk actions (one transaction, one audit row per question)
// ------------------------------------------------------------

/** "Publier": drafts become visible to students; already published ones are skipped. */
export async function bulkPublish(actor: Actor, facultyId: string, ids: readonly string[], now: Date = new Date()): Promise<BulkResult> {
  assertCanPublish(actor);
  return prisma.$transaction(async (tx) => {
    const rows = await loadTargets(tx, facultyId, ids);
    const drafts = rows.filter((r) => r.status === "DRAFT");
    await publishRows(tx, actor, facultyId, drafts, now);
    return { changed: drafts.length, skipped: rows.length - drafts.length, touchedPublished: drafts.length > 0 };
  }, TX);
}

/** "Repasser en brouillon": students stop getting them in new sessions; sessions already made keep them. */
export async function bulkUnpublish(actor: Actor, facultyId: string, ids: readonly string[], now: Date = new Date()): Promise<BulkResult> {
  assertCanPublish(actor);
  return prisma.$transaction(async (tx) => {
    const rows = await loadTargets(tx, facultyId, ids);
    const published = rows.filter((r) => r.status === "PUBLISHED");
    if (published.length > 0) {
      await tx.question.updateMany({
        where: { id: { in: published.map((r) => r.id) } },
        data: { status: "DRAFT", updatedById: actor.id, updatedAt: now },
      });
      await writeAudits(
        tx,
        published.map((r): AuditEntry => ({
          actorId: actor.id,
          facultyId,
          action: "UPDATE",
          entityType: "question",
          entityId: r.id,
          before: { status: "PUBLISHED" },
          after: { status: "DRAFT" },
        })),
      );
    }
    return { changed: published.length, skipped: rows.length - published.length, touchedPublished: published.length > 0 };
  }, TX);
}

/** "Changer de cours": the course must belong to the module of every chosen question. */
export async function bulkChangeCourse(actor: Actor, facultyId: string, ids: readonly string[], courseId: string, now: Date = new Date()): Promise<BulkResult> {
  return prisma.$transaction(async (tx) => {
    const rows = await loadTargets(tx, facultyId, ids);
    assertCanEdit(actor, rows);
    const course = await tx.course.findFirst({ where: { id: courseId, module: { facultyYear: { facultyId } } }, select: { moduleId: true } });
    if (!course) throw new AdminError(NOT_IN_FACULTY);
    if (rows.some((r) => r.moduleId !== course.moduleId)) throw new AdminError(COURSE_NOT_SHARED);
    const moving = rows.filter((r) => r.courseId !== courseId);
    if (moving.length > 0) {
      await tx.question.updateMany({ where: { id: { in: moving.map((r) => r.id) } }, data: { courseId, updatedById: actor.id, updatedAt: now } });
      await writeAudits(
        tx,
        moving.map((r): AuditEntry => ({
          actorId: actor.id,
          facultyId,
          action: "UPDATE",
          entityType: "question",
          entityId: r.id,
          before: { courseId: r.courseId },
          after: { courseId },
        })),
      );
    }
    return { changed: moving.length, skipped: rows.length - moving.length, touchedPublished: moving.some((r) => r.status === "PUBLISHED") };
  }, TX);
}

/** "Supprimer": soft delete (restorable from the trash), each exam renumbered once. */
export async function bulkDelete(actor: Actor, facultyId: string, ids: readonly string[], now: Date = new Date()): Promise<BulkResult> {
  return prisma.$transaction(async (tx) => {
    const rows = await loadTargets(tx, facultyId, ids);
    assertCanEdit(actor, rows);
    const exams = await lockExams(tx, rows.map((r) => r.examId));
    await tx.question.updateMany({ where: { id: { in: rows.map((r) => r.id) }, deletedAt: null }, data: { deletedAt: now, updatedById: actor.id } });
    for (const examId of exams) await compactExam(tx, examId);
    await writeAudits(
      tx,
      rows.map((r): AuditEntry => ({
        actorId: actor.id,
        facultyId,
        action: "DELETE",
        entityType: "question",
        entityId: r.id,
        before: { status: r.status, courseId: r.courseId, clinicalCaseId: r.clinicalCaseId, position: r.position },
      })),
    );
    return { changed: rows.length, skipped: 0, touchedPublished: rows.some((r) => r.status === "PUBLISHED") };
  }, TX);
}

/**
 * "Envoyer en relecture" (S3): the author's working drafts enter the admin review queue.
 * Published, sent-back (they are fixed by saving them) and already ready drafts are skipped.
 */
export async function bulkSendToReview(actor: Actor, facultyId: string, ids: readonly string[], now: Date = new Date()): Promise<BulkResult> {
  return prisma.$transaction(async (tx) => {
    const rows = await loadTargets(tx, facultyId, ids);
    assertCanEdit(actor, rows);
    const sending = rows.filter((r) => r.status === "DRAFT" && r.reviewNote === null && r.readyForReviewAt === null);
    if (sending.length > 0) {
      // updatedAt untouched: the question itself didn't change (an open editor stays valid)
      await tx.question.updateMany({ where: { id: { in: sending.map((r) => r.id) } }, data: { readyForReviewAt: now } });
      await writeAudits(tx, sending.map((r) => readyAudit(actor.id, facultyId, r.id)));
    }
    return { changed: sending.length, skipped: rows.length - sending.length, touchedPublished: false };
  }, TX);
}

// ------------------------------------------------------------
// Write: trash
// ------------------------------------------------------------

export interface RestoreResult {
  examId: string;
  status: "DRAFT" | "PUBLISHED";
  /** Its case was deleted meanwhile: it comes back standalone, as a draft. */
  leftCase: boolean;
  touchedPublished: boolean;
}

/**
 * "Restaurer": back at the end of its exam (or of its case, when the case still exists).
 * When the case was deleted meanwhile, it comes back standalone and as a draft, so
 * students never get a case question without its case. Its course always exists
 * (Restrict foreign key; merges move deleted questions too).
 */
export async function restoreQuestion(actor: Actor, facultyId: string, id: string, now: Date = new Date()): Promise<RestoreResult> {
  return prisma.$transaction(async (tx) => {
    const [row] = await loadTargets(tx, facultyId, [id], true).catch(() => {
      throw new AdminError(NOT_DELETED);
    });
    assertCanEdit(actor, [row]);
    await lockExam(tx, row.examId);
    const caseAlive = row.clinicalCaseId
      ? (await tx.clinicalCase.count({ where: { id: row.clinicalCaseId, deletedAt: null } })) === 1
      : false;
    const leftCase = row.clinicalCaseId !== null && !caseAlive;
    const caseId = caseAlive ? row.clinicalCaseId : null;
    const position = await appendPlace(tx, row.examId, caseId);
    const status = leftCase ? "DRAFT" : row.status;

    await tx.question.update({
      where: { id },
      data: { deletedAt: null, position, clinicalCaseId: caseId, status, updatedById: actor.id, updatedAt: now },
      select: { id: true },
    });
    if (status === "PUBLISHED") await tx.exam.updateMany({ where: { id: row.examId, publishedAt: null }, data: { publishedAt: now } });
    await writeAudit(tx, {
      actorId: actor.id,
      facultyId,
      action: "UPDATE",
      entityType: "question",
      entityId: id,
      before: { deleted: true, status: row.status, clinicalCaseId: row.clinicalCaseId, position: row.position },
      after: { deleted: false, status, clinicalCaseId: caseId, position },
    });
    return { examId: row.examId, status, leftCase, touchedPublished: status === "PUBLISHED" };
  }, TX);
}

// ------------------------------------------------------------
// Write: review queue
// ------------------------------------------------------------

/** The queue's question, unchanged since the admin read it and still waiting. */
async function loadWaiting(tx: Tx, facultyId: string, id: string, expectedUpdatedAt: Date): Promise<TargetRow> {
  const [row] = await loadTargets(tx, facultyId, [id]);
  const current = await tx.question.findUniqueOrThrow({ where: { id }, select: { status: true, reviewNote: true, updatedAt: true } });
  if (current.status !== "DRAFT" || current.reviewNote !== null || current.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    throw new AdminError(ALREADY_REVIEWED);
  }
  return row;
}

/** "Publier" (Enter) in the review queue. */
export async function publishReviewed(actor: Actor, facultyId: string, id: string, expectedUpdatedAt: Date, now: Date = new Date()): Promise<void> {
  assertCanPublish(actor);
  await prisma.$transaction(async (tx) => {
    const row = await loadWaiting(tx, facultyId, id, expectedUpdatedAt);
    await publishRows(tx, actor, facultyId, [row], now);
  }, TX);
}

/**
 * "Renvoyer": the draft goes back to its author with the comment. It leaves the queue
 * until its author saves it again (saving clears the comment).
 */
export async function sendBack(actor: Actor, facultyId: string, id: string, note: string, expectedUpdatedAt: Date, now: Date = new Date()): Promise<void> {
  assertCanPublish(actor);
  await prisma.$transaction(async (tx) => {
    await loadWaiting(tx, facultyId, id, expectedUpdatedAt);
    await tx.question.update({
      where: { id },
      // Out of the queue until its author fixes it (saving sends it back: readyAfterSave)
      data: { reviewNote: note, reviewedById: actor.id, reviewedAt: now, updatedAt: now, readyForReviewAt: null },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      facultyId,
      action: "UPDATE",
      entityType: "question",
      entityId: id,
      before: { reviewNote: null },
      after: { reviewNote: note },
    });
  }, TX);
}
