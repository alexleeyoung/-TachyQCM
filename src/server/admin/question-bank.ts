import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { examAdminLabel, excerpt, orderExamContent } from "@/lib/admin/exams";
import {
  algiersDayEnd,
  algiersDayStart,
  idQuery,
  likeContains,
  type BankTab,
  type BankSort,
  type BankState,
  type BankType,
} from "@/lib/admin/question-bank";
import { pageWindow } from "@/lib/admin/table-url";
import { canEditCase, canEditQuestion } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { searchTerms } from "@/lib/sessions/exam-filters";
import { examLabel } from "@/lib/sessions/exams";
import { writeAudit, writeAudits, type AuditEntry } from "@/server/audit";
import { appendPlace, compactExam, lockExam } from "@/server/admin/ordering";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { markExamPublished, NOT_YOURS, SIMILAR_THRESHOLD, type Actor } from "@/server/admin/questions";
import type { BankCounts, BankOptions, BankPage, BankRow, BulkResult } from "@/types/admin-question-bank";

// Question bank and trash of one faculty (admin part 7). Every read starts
// from `fy.faculty_id = <faculty>`; every write first checks that all the ids it got
// belong to the faculty (one count, refused as a whole otherwise).

type Tx = Prisma.TransactionClient;

const TX = { timeout: 20_000 };

export const SOME_NOT_IN_FACULTY = "Certaines questions sont introuvables dans cette faculté (supprimées ou d'une autre faculté).";
export const COURSE_NOT_SHARED = "Ce cours n'appartient pas au module de toutes les questions choisies.";
export const NOT_DELETED = "Cette question n'est pas dans la corbeille.";
export const CASE_DELETED_NOT_YOURS = "Son cas clinique a été supprimé : demande à un admin de la restaurer.";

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

function tabCondition(tab: BankTab): Prisma.Sql {
  if (tab === "trash") return Prisma.sql`q.deleted_at IS NOT NULL`;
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

function orderFor(tab: BankTab, sort: BankSort): Prisma.Sql {
  if (tab === "trash") return Prisma.sql`q.deleted_at DESC, q.id`;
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

async function queryPage(facultyId: string, tab: BankTab, state: BankState, scope: BankScope, skip: number, take: number): Promise<RawRow[]> {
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
export async function listQuestionsAdmin(facultyId: string, tab: BankTab, state: BankState, scope: BankScope = {}): Promise<BankPage> {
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

/** Tab counts: live questions and trash (`scope.authorId`: "Mes questions"). */
export async function getBankCounts(facultyId: string, scope: BankScope = {}): Promise<BankCounts> {
  const author = scope.authorId ? Prisma.sql`AND q.created_by_id = ${scope.authorId}` : Prisma.empty;
  const [row] = await prisma.$queryRaw<BankCounts[]>`
    SELECT COUNT(*) FILTER (WHERE q.deleted_at IS NULL)::int AS "all",
           COUNT(*) FILTER (WHERE q.deleted_at IS NOT NULL)::int AS "trash"
    FROM questions q
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    WHERE fy.faculty_id = ${facultyId} ${author}`;
  return row ?? { all: 0, trash: 0 };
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
// Read: exam order (reports inbox)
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

// ------------------------------------------------------------
// Write: shared checks
// ------------------------------------------------------------

interface TargetRow {
  id: string;
  examId: string;
  moduleId: string;
  courseId: string;
  createdById: string | null;
  clinicalCaseId: string | null;
  position: number;
}

/**
 * Every id is a question of this faculty, live (or in the trash with `deleted`): one
 * query, the whole action refused otherwise. Rows come locked for the transaction.
 */
async function loadTargets(tx: Tx, facultyId: string, ids: readonly string[], deleted = false): Promise<TargetRow[]> {
  const rows = await tx.$queryRaw<TargetRow[]>`
    SELECT q.id, q.exam_id AS "examId", e.module_id AS "moduleId", q.course_id AS "courseId",
           q.created_by_id AS "createdById", q.clinical_case_id AS "clinicalCaseId", q.position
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

/** Exams of the questions, locked in a fixed order (two bulk actions never wait on each other in a cycle). */
async function lockExams(tx: Tx, examIds: Iterable<string>): Promise<string[]> {
  const sorted = [...new Set(examIds)].sort();
  for (const id of sorted) await lockExam(tx, id);
  return sorted;
}

// ------------------------------------------------------------
// Write: bulk actions (one transaction, one audit row per question)
// ------------------------------------------------------------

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
    return { changed: moving.length, skipped: rows.length - moving.length };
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
        before: { courseId: r.courseId, clinicalCaseId: r.clinicalCaseId, position: r.position },
      })),
    );
    return { changed: rows.length, skipped: 0 };
  }, TX);
}

// ------------------------------------------------------------
// Write: trash
// ------------------------------------------------------------

export interface RestoreResult {
  examId: string;
  /** Its case had been deleted: it came back with the question. */
  restoredCase: boolean;
}

/**
 * "Restaurer": back for students at the end of its exam, or of its case. A case deleted
 * meanwhile comes back with it (it is only soft-deleted while deleted questions point to
 * it), so students never get a case question without its case; sub admins only when the
 * case is theirs too. Its course always exists (Restrict foreign key; merges move deleted
 * questions too).
 */
export async function restoreQuestion(actor: Actor, facultyId: string, id: string, now: Date = new Date()): Promise<RestoreResult> {
  return prisma.$transaction(async (tx) => {
    const [row] = await loadTargets(tx, facultyId, [id], true).catch(() => {
      throw new AdminError(NOT_DELETED);
    });
    assertCanEdit(actor, [row]);
    await lockExam(tx, row.examId);
    const restoredCase = row.clinicalCaseId !== null && (await restoreCase(tx, actor, facultyId, row.examId, row.clinicalCaseId));
    const position = await appendPlace(tx, row.examId, row.clinicalCaseId);

    await tx.question.update({
      where: { id },
      // Step 1 only (status is dropped in step 2): a draft deleted before direct publish
      data: { deletedAt: null, position, status: "PUBLISHED", updatedById: actor.id, updatedAt: now },
      select: { id: true },
    });
    await markExamPublished(tx, row.examId, now);
    await writeAudit(tx, {
      actorId: actor.id,
      facultyId,
      action: "UPDATE",
      entityType: "question",
      entityId: id,
      before: { deleted: true, clinicalCaseId: row.clinicalCaseId, position: row.position },
      after: { deleted: false, clinicalCaseId: row.clinicalCaseId, position },
    });
    return { examId: row.examId, restoredCase };
  }, TX);
}

/** Brings a deleted case back at the end of its exam (false: it was live). The exam must be locked. */
async function restoreCase(tx: Tx, actor: Actor, facultyId: string, examId: string, caseId: string): Promise<boolean> {
  const clinicalCase = await tx.clinicalCase.findUniqueOrThrow({ where: { id: caseId }, select: { deletedAt: true, createdById: true, position: true } });
  if (clinicalCase.deletedAt === null) return false;
  if (!canEditCase(actor, clinicalCase.createdById)) throw new AdminError(CASE_DELETED_NOT_YOURS);
  const position = await appendPlace(tx, examId);
  await tx.clinicalCase.update({ where: { id: caseId }, data: { deletedAt: null, position }, select: { id: true } });
  await writeAudit(tx, {
    actorId: actor.id,
    facultyId,
    action: "UPDATE",
    entityType: "clinical_case",
    entityId: caseId,
    before: { deleted: true, position: clinicalCase.position },
    after: { deleted: false, position },
  });
  return true;
}
