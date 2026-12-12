import "server-only";

import { cache } from "react";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { examAdminLabel, excerpt } from "@/lib/admin/exams";
import { formFromSaved } from "@/lib/admin/question-form";
import {
  activeEscalation,
  REJECT_NOTE_REQUIRED,
  rejectNoteMissing,
  REPORT_LIST_SIZE,
  sortReportGroups,
  suspectOption,
  SUSPECT_MIN_ANSWERS,
  SUSPECT_SHARE,
  TAB_STATUS,
  type ReportState,
  type ReportTab,
} from "@/lib/admin/reports";
import { canEditQuestion } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { examLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { writeAudit } from "@/server/audit";
import { sendReportFixedEmail } from "@/server/email";
import { examOrders, textCondition } from "@/server/admin/question-bank";
import { getStaffComments } from "@/server/admin/question-comments";
import { NOT_YOURS, type Actor } from "@/server/admin/questions";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { getOptionStats } from "@/server/player";
import { rateLimit } from "@/server/rate-limit";
import type {
  CloseReportsResult,
  ReportClosure,
  ReportGroup,
  ReportGroupDetail,
  ReportList,
  ReportTabCounts,
  SuspectInfo,
} from "@/types/admin-reports";
import type { ReportReasonCode } from "@/types/player";

// Reports inbox of one faculty (admin part 12). A report belongs to its question's faculty
// (question → exam → module → faculty year). Every read starts from `fy.faculty_id`; every
// write checks the question first. Built role-aware: `ownerId` limits everything to the
// questions a sub admin wrote (their `/redaction` inbox, later).

export const ALREADY_CLOSED = "Ces signalements ont déjà été traités. La liste a été mise à jour.";

export interface InboxScope {
  /** Sub admins: only their own questions. */
  ownerId?: string | null;
}

const FROM = Prisma.sql`
  FROM questions q
  JOIN exams e ON e.id = q.exam_id
  JOIN modules m ON m.id = e.module_id
  JOIN faculty_years fy ON fy.id = m.faculty_year_id`;

function ownerCondition(scope: InboxScope): Prisma.Sql {
  return scope.ownerId ? Prisma.sql`AND q.created_by_id = ${scope.ownerId}` : Prisma.empty;
}

/** Level, module, exam type, author and search (the reason is a group condition, see below). */
function questionFilters(state: ReportState, scope: InboxScope): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  const { level, module, kind, author } = state.filters;
  if (level.length > 0) parts.push(Prisma.sql`fy.id = ANY(${level})`);
  if (module.length > 0) parts.push(Prisma.sql`m.id = ANY(${module})`);
  if (kind.length > 0) parts.push(Prisma.sql`e.kind::text = ANY(${kind})`);
  // A sub admin's inbox is always their own questions: `author=` in the URL changes nothing
  if (author.length > 0 && !scope.ownerId) parts.push(Prisma.sql`q.created_by_id = ANY(${author})`);
  const text = state.q ? textCondition(state.q) : null;
  if (text) parts.push(text);
  return parts.length > 0 ? Prisma.sql`AND ${Prisma.join(parts, " AND ")}` : Prisma.empty;
}

// ------------------------------------------------------------
// G5: suspect questions
// ------------------------------------------------------------

interface SuspectRow extends SuspectInfo {
  questionId: string;
  hasOpenReports: boolean;
}

/**
 * Published QCM / QCS of the faculty where an option marked wrong was chosen by at least
 * SUSPECT_SHARE % of at least SUSPECT_MIN_ANSWERS answers (the same rounding as the
 * player's statistics). "Correction vérifiée" hides a question until it is edited again.
 * One query, once per request.
 */
export const loadSuspects = cache(async (facultyId: string, ownerId: string | null = null): Promise<Map<string, SuspectRow>> => {
  const rows = await prisma.$queryRaw<SuspectRow[]>`
    WITH qs AS (
      SELECT q.id ${FROM}
      WHERE fy.faculty_id = ${facultyId} AND q.deleted_at IS NULL AND q.status = 'PUBLISHED'
        AND q.question_type IN ('QCM', 'QCS') ${ownerCondition({ ownerId })}
        AND NOT EXISTS (
          SELECT 1 FROM audit_logs a
          WHERE a.entity_type = 'question' AND a.entity_id = q.id
            AND a.after->>'suspectChecked' = 'true' AND a.created_at >= q.updated_at)
    ),
    ans AS (
      SELECT sq.question_id, sq.selected_options FROM session_questions sq JOIN qs ON qs.id = sq.question_id
      WHERE sq.answered_at IS NOT NULL AND cardinality(sq.selected_options) > 0
    ),
    totals AS (
      SELECT question_id, COUNT(*)::int AS total FROM ans GROUP BY 1 HAVING COUNT(*) >= ${SUSPECT_MIN_ANSWERS}
    ),
    picks AS (
      SELECT a.question_id, l.label, COUNT(*)::int AS n
      FROM ans a JOIN totals t USING (question_id) CROSS JOIN LATERAL unnest(a.selected_options) AS l(label)
      GROUP BY 1, 2
    )
    SELECT DISTINCT ON (p.question_id)
           p.question_id AS "questionId", p.label, ROUND(p.n * 100.0 / t.total)::int AS share, t.total,
           EXISTS (SELECT 1 FROM question_reports r WHERE r.question_id = p.question_id AND r.status = 'OPEN') AS "hasOpenReports"
    FROM picks p
    JOIN totals t USING (question_id)
    JOIN options o ON o.question_id = p.question_id AND o.label = p.label AND NOT o.is_correct
    WHERE ROUND(p.n * 100.0 / t.total) >= ${SUSPECT_SHARE}
    ORDER BY p.question_id, p.n DESC, p.label`;
  return new Map(rows.map((r) => [r.questionId, r]));
});

const suspectInfo = (row: SuspectRow | undefined): SuspectInfo | null => (row ? { label: row.label, share: row.share, total: row.total } : null);

// ------------------------------------------------------------
// Read: counts and the list
// ------------------------------------------------------------

/** Questions with reports of each status, and suspect questions nobody reported yet. */
export async function getReportTabCounts(facultyId: string, scope: InboxScope = {}): Promise<ReportTabCounts> {
  const [rows, suspects] = await Promise.all([
    prisma.$queryRaw<{ status: "OPEN" | "FIXED" | "REJECTED"; groups: number }[]>`
      SELECT r.status::text AS status, COUNT(DISTINCT r.question_id)::int AS groups
      FROM question_reports r JOIN questions q ON q.id = r.question_id
      JOIN exams e ON e.id = q.exam_id JOIN modules m ON m.id = e.module_id JOIN faculty_years fy ON fy.id = m.faculty_year_id
      WHERE fy.faculty_id = ${facultyId} AND q.deleted_at IS NULL ${ownerCondition(scope)}
      GROUP BY 1`,
    loadSuspects(facultyId, scope.ownerId ?? null),
  ]);
  const of = (status: string) => rows.find((r) => r.status === status)?.groups ?? 0;
  return {
    open: of("OPEN"),
    fixed: of("FIXED"),
    rejected: of("REJECTED"),
    suspect: [...suspects.values()].filter((s) => !s.hasOpenReports).length,
  };
}

interface GroupRow {
  questionId: string;
  examId: string;
  type: ReportGroup["type"];
  inCase: boolean;
  statement: string;
  authorName: string | null;
  examYear: number;
  period: ExamPeriod;
  moduleName: string;
  count: number;
  reasons: Partial<Record<ReportReasonCode, number>> | null;
  oldestAt: Date | null;
  newestAt: Date | null;
  handledAt: Date | null;
  handledByName: string | null;
  escalatedAt: Date | null;
  escalationNote: string | null;
  escalatedByName: string | null;
  totalGroups: number;
}

/**
 * R2: the latest "Demander à un admin" on the question since its last decision (a closing
 * sets `handled_at`, so a later escalation is still pending). One row at most per question.
 */
const ESCALATION_JOIN = Prisma.sql`
  LEFT JOIN LATERAL (
    SELECT a.created_at AS at, a.after->>'note' AS note, COALESCE(au.name, au.email) AS by_name
    FROM audit_logs a LEFT JOIN users au ON au.id = a.actor_id
    WHERE a.entity_type = 'question_report' AND a.entity_id = q.id AND a.after->>'escalated' = 'true'
      AND a.created_at > COALESCE((SELECT MAX(r4.handled_at) FROM question_reports r4 WHERE r4.question_id = q.id), '-infinity'::timestamp)
    ORDER BY a.created_at DESC
    LIMIT 1
  ) esc ON TRUE`;

const QUESTION_COLUMNS = Prisma.sql`
  q.id AS "questionId", q.exam_id AS "examId", q.question_type::text AS type, (q.clinical_case_id IS NOT NULL) AS "inCase",
  q.statement, COALESCE(u.name, u.email) AS "authorName",
  e.exam_year AS "examYear", e.period::text AS period, m.name AS "moduleName"`;

async function reportRows(facultyId: string, status: "OPEN" | "FIXED" | "REJECTED", state: ReportState, scope: InboxScope): Promise<GroupRow[]> {
  const reasons = state.filters.reason;
  const reasonHaving = reasons.length > 0 ? Prisma.sql`HAVING COUNT(*) FILTER (WHERE r.reason::text = ANY(${reasons})) > 0` : Prisma.empty;
  const open = status === "OPEN";
  // Escalations wait on open reports only; the admin inbox lists them first
  const escalation = open ? ESCALATION_JOIN : Prisma.sql`LEFT JOIN LATERAL (SELECT NULL::timestamp AS at, NULL::text AS note, NULL::text AS by_name) esc ON TRUE`;
  const escalatedOnly = open && state.filters.escalated.length > 0 ? Prisma.sql`AND esc.at IS NOT NULL` : Prisma.empty;
  const escalatedFirst = open && !scope.ownerId ? Prisma.sql`(esc.at IS NOT NULL) DESC,` : Prisma.empty;
  const order = open
    ? Prisma.sql`${escalatedFirst} (COUNT(*) FILTER (WHERE r.reason = 'WRONG_ANSWER') > 0) DESC, COUNT(*) DESC, MIN(r.created_at), q.id`
    : Prisma.sql`MAX(r.handled_at) DESC NULLS LAST, q.id`;
  return prisma.$queryRaw<GroupRow[]>`
    SELECT ${QUESTION_COLUMNS},
           COUNT(*)::int AS count,
           (SELECT json_object_agg(x.reason, x.n) FROM (
              SELECT r3.reason::text AS reason, COUNT(*)::int AS n FROM question_reports r3
              WHERE r3.question_id = q.id AND r3.status::text = ${status} GROUP BY 1) x) AS reasons,
           MIN(r.created_at) AS "oldestAt", MAX(r.created_at) AS "newestAt", MAX(r.handled_at) AS "handledAt",
           (SELECT COALESCE(h.name, h.email) FROM question_reports r2 JOIN users h ON h.id = r2.handled_by_id
             WHERE r2.question_id = q.id AND r2.status::text = ${status} ORDER BY r2.handled_at DESC NULLS LAST LIMIT 1) AS "handledByName",
           esc.at AS "escalatedAt", esc.note AS "escalationNote", esc.by_name AS "escalatedByName",
           COUNT(*) OVER ()::int AS "totalGroups"
    FROM question_reports r
    JOIN questions q ON q.id = r.question_id
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    LEFT JOIN users u ON u.id = q.created_by_id
    ${escalation}
    WHERE fy.faculty_id = ${facultyId} AND q.deleted_at IS NULL AND r.status::text = ${status}
      ${ownerCondition(scope)} ${questionFilters(state, scope)} ${escalatedOnly}
    GROUP BY q.id, e.id, m.id, u.id, esc.at, esc.note, esc.by_name
    ${reasonHaving}
    ORDER BY ${order}
    LIMIT ${REPORT_LIST_SIZE}`;
}

/** "Suspectes": suspect questions without open reports (those already are in "Ouverts"). */
async function suspectRows(facultyId: string, state: ReportState, scope: InboxScope, suspects: Map<string, SuspectRow>): Promise<GroupRow[]> {
  const ids = [...suspects.values()].filter((s) => !s.hasOpenReports).map((s) => s.questionId);
  // Reasons don't apply to questions nobody reported
  if (ids.length === 0 || state.filters.reason.length > 0) return [];
  const rows = await prisma.$queryRaw<Pick<GroupRow, "questionId" | "examId" | "type" | "inCase" | "statement" | "authorName" | "examYear" | "period" | "moduleName">[]>`
    SELECT ${QUESTION_COLUMNS}
    ${FROM}
    LEFT JOIN users u ON u.id = q.created_by_id
    WHERE fy.faculty_id = ${facultyId} AND q.id = ANY(${ids}) ${ownerCondition(scope)} ${questionFilters(state, scope)}`;
  return rows.map((r) => ({
    ...r,
    count: 0,
    reasons: {},
    oldestAt: null,
    newestAt: null,
    handledAt: null,
    handledByName: null,
    escalatedAt: null,
    escalationNote: null,
    escalatedByName: null,
    totalGroups: rows.length,
  }));
}

/** One tab of the inbox: questions grouped, in priority order (first REPORT_LIST_SIZE). */
export async function listReportGroups(facultyId: string, tab: ReportTab, state: ReportState, scope: InboxScope = {}): Promise<ReportList> {
  const status = TAB_STATUS[tab];
  const suspects = await loadSuspects(facultyId, scope.ownerId ?? null);
  const rows = status ? await reportRows(facultyId, status, state, scope) : await suspectRows(facultyId, state, scope, suspects);
  const { place } = await examOrders([...new Set(rows.map((r) => r.examId))]);

  const groups = rows.map(
    (r): ReportGroup => ({
      questionId: r.questionId,
      number: place.get(r.questionId)?.number ?? 1,
      examAdminLabel: examAdminLabel({ moduleName: r.moduleName, examYear: r.examYear, period: r.period }),
      excerpt: excerpt(r.statement, 110),
      type: r.type,
      inCase: r.inCase,
      authorName: r.authorName,
      reasons: r.reasons ?? {},
      count: r.count,
      newestAt: r.newestAt?.toISOString() ?? null,
      oldestAt: r.oldestAt?.toISOString() ?? null,
      handledAt: r.handledAt?.toISOString() ?? null,
      handledByName: r.handledByName,
      suspect: suspectInfo(suspects.get(r.questionId)),
      escalation: r.escalatedAt ? { at: r.escalatedAt.toISOString(), byName: r.escalatedByName, note: r.escalationNote ?? "" } : null,
    }),
  );
  return { groups: sortReportGroups(tab, groups, { escalatedFirst: !scope.ownerId }), total: rows[0]?.totalGroups ?? 0 };
}

// ------------------------------------------------------------
// Read: one question's detail
// ------------------------------------------------------------

function closureOf(row: { createdAt: Date; actor: { name: string | null; email: string } | null; after: Prisma.JsonValue }): ReportClosure | null {
  const after = (row.after ?? {}) as Record<string, unknown>;
  const actorName = row.actor ? (row.actor.name ?? row.actor.email) : null;
  if (after.suspectChecked === true) return { at: row.createdAt.toISOString(), actorName, kind: "CHECKED", count: 0, note: null };
  if (after.escalated === true) {
    return { at: row.createdAt.toISOString(), actorName, kind: "ESCALATED", count: 0, note: typeof after.note === "string" && after.note ? after.note : null };
  }
  if (after.status !== "FIXED" && after.status !== "REJECTED") return null;
  return {
    at: row.createdAt.toISOString(),
    actorName,
    kind: after.status,
    count: typeof after.count === "number" ? after.count : 0,
    note: typeof after.note === "string" && after.note ? after.note : null,
  };
}

/** The question as stored (correction and explanation), every report, the option statistics and past decisions. Null outside the faculty. */
export async function getReportGroup(facultyId: string, questionId: string, scope: InboxScope = {}): Promise<ReportGroupDetail | null> {
  const question = await prisma.question.findFirst({
    where: {
      id: questionId,
      deletedAt: null,
      exam: { module: { facultyYear: { facultyId } } },
      ...(scope.ownerId ? { createdById: scope.ownerId } : {}),
    },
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
      updatedAt: true,
      createdBy: { select: { name: true, email: true } },
      course: { select: { name: true } },
      exam: { select: { examYear: true, period: true, kind: true, module: { select: { name: true } } } },
      options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
    },
  });
  if (!question) return null;

  const [{ place, cases }, reports, stats, audits, comments] = await Promise.all([
    examOrders([question.examId]),
    prisma.questionReport.findMany({
      where: { questionId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        reason: true,
        message: true,
        status: true,
        createdAt: true,
        handledAt: true,
        user: { select: { id: true, name: true, email: true } },
        handledBy: { select: { name: true, email: true } },
      },
    }),
    // All students' answers, from the first one (the player waits for 20)
    getOptionStats([questionId], 1),
    prisma.auditLog.findMany({
      where: {
        entityId: questionId,
        OR: [{ entityType: "question_report" }, { entityType: "question", after: { path: ["suspectChecked"], equals: true } }],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { createdAt: true, after: true, actor: { select: { name: true, email: true } } },
    }),
    getStaffComments(questionId),
  ]);

  const at = place.get(questionId) ?? { number: 1, total: 1, caseNumber: null, index: 0, caseSize: 0 };
  const kase = question.clinicalCaseId ? cases.get(question.clinicalCaseId) : undefined;
  const exam = { moduleName: question.exam.module.name, examYear: question.exam.examYear, period: question.exam.period, kind: question.exam.kind };
  const optionStats = stats.get(questionId) ?? null;
  const closures = audits.map(closureOf).filter((c): c is ReportClosure => c !== null);
  const checked = closures.some((c) => c.kind === "CHECKED" && new Date(c.at) >= question.updatedAt);
  const correct = question.options.filter((o) => o.isCorrect).map((o) => o.label);
  const escalation = activeEscalation(closures, reports.some((r) => r.status === "OPEN"));

  return {
    questionId,
    status: question.status,
    values: formFromSaved({ ...question, type: question.questionType }),
    number: at.number,
    total: at.total,
    courseName: question.course.name,
    examAdminLabel: examAdminLabel(exam),
    examStudentLabel: examLabel(exam),
    authorName: question.createdBy?.name ?? question.createdBy?.email ?? null,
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
    optionStats,
    suspect: question.questionType === "QROC" || checked ? null : suspectOption(optionStats, correct),
    comments,
    reports: reports.map((r) => ({
      id: r.id,
      reason: r.reason,
      message: r.message,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      studentId: r.user.id,
      studentName: r.user.name ?? r.user.email,
      handledAt: r.handledAt?.toISOString() ?? null,
      handledByName: r.handledBy ? (r.handledBy.name ?? r.handledBy.email) : null,
    })),
    closures,
    escalation: escalation ? { at: escalation.at, byName: escalation.actorName, note: escalation.note ?? "" } : null,
  };
}

// ------------------------------------------------------------
// Write: close, and "Correction vérifiée"
// ------------------------------------------------------------

/** A question of this faculty the actor may handle reports of (admins: all; sub admins: their own). */
async function handledQuestion(actor: Actor, facultyId: string, questionId: string) {
  const question = await prisma.question.findFirst({
    where: { id: questionId, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    select: {
      createdById: true,
      updatedAt: true,
      examId: true,
      exam: { select: { examYear: true, period: true, kind: true, module: { select: { name: true, facultyYear: { select: { faculty: { select: { name: true, slug: true } } } } } } } },
    },
  });
  if (!question) throw new AdminError(NOT_IN_FACULTY);
  if (!canEditQuestion(actor, question.createdById)) throw new AdminError(NOT_YOURS);
  return question;
}

export interface CloseReportsInput {
  questionId: string;
  /** The open reports the admin saw: one arriving meanwhile stays open. */
  reportIds: string[];
  status: "FIXED" | "REJECTED";
  note?: string | null;
}

export interface CloseOptions {
  now?: Date;
  send?: typeof sendReportFixedEmail;
  /** Per-student limit of "Merci" emails (G3). */
  allowThanks?: (userId: string) => Promise<boolean>;
}

/**
 * Closes the open reports the admin saw (`FIXED` or `REJECTED`, who and when), with one
 * audit row for the whole action (the rejection note lives there). Fixed: each reporter
 * gets one "Merci" email, after the commit, within the per-student limit.
 */
export async function closeReports(actor: Actor, facultyId: string, input: CloseReportsInput, options: CloseOptions = {}): Promise<CloseReportsResult> {
  const { now = new Date(), send = sendReportFixedEmail, allowThanks = (userId) => rateLimit("report-thanks", userId) } = options;
  const note = input.status === "REJECTED" ? input.note?.trim() || null : null;
  // R1: a sub admin explains a rejection (an admin checks it later in the audit log)
  if (input.status === "REJECTED" && rejectNoteMissing(actor.role, note)) throw new AdminError(REJECT_NOTE_REQUIRED);
  const question = await handledQuestion(actor, facultyId, input.questionId);

  const closed = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; userId: string }[]>`
      UPDATE question_reports
      SET status = ${input.status}::"ReportStatus", handled_by_id = ${actor.id}, handled_at = ${now}
      WHERE id = ANY(${input.reportIds}) AND question_id = ${input.questionId} AND status = 'OPEN'
      RETURNING id, user_id AS "userId"`;
    if (rows.length === 0) throw new AdminError(ALREADY_CLOSED);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "question_report",
      entityId: input.questionId,
      facultyId,
      before: { status: "OPEN", reportIds: rows.map((r) => r.id) },
      after: { status: input.status, count: rows.length, reportIds: rows.map((r) => r.id), note },
    });
    return rows;
  });

  if (input.status !== "FIXED") return { closed: closed.length, thanked: 0 };

  const userIds = [...new Set(closed.map((r) => r.userId))];
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } });
  const faculty = question.exam.module.facultyYear.faculty;
  const label = examLabel({ moduleName: question.exam.module.name, examYear: question.exam.examYear, period: question.exam.period, kind: question.exam.kind });
  let thanked = 0;
  await Promise.all(
    users.map(async (user) => {
      if (!(await allowThanks(user.id))) return;
      thanked += 1;
      await send(user.email, label, faculty.name, faculty.slug).catch((e) => console.error("[reports] thanks email failed", e));
    }),
  );
  return { closed: closed.length, thanked };
}

export const NOTHING_TO_ESCALATE = "Ces signalements ne sont plus ouverts. La liste a été mise à jour.";
export const ALREADY_ESCALATED = "Tu as déjà demandé l'avis d'un admin sur cette question.";

/**
 * R2 "Demander à un admin": the reports stay open, the question gets the "Escaladé" tag and
 * goes to the top of the admin inbox with the note. No table: one audit row, read by the inbox,
 * until the next decision on the question's reports.
 */
export async function escalateReports(actor: Actor, facultyId: string, questionId: string, note: string): Promise<{ count: number }> {
  await handledQuestion(actor, facultyId, questionId);
  return prisma.$transaction(async (tx) => {
    const open = await tx.questionReport.findMany({ where: { questionId, status: "OPEN" }, select: { id: true } });
    if (open.length === 0) throw new AdminError(NOTHING_TO_ESCALATE);
    // Only the latest decision matters: an escalation still pending, or a closing
    const decisions = await tx.auditLog.findMany({
      where: { entityType: "question_report", entityId: questionId },
      orderBy: { createdAt: "desc" },
      take: 1,
      select: { after: true },
    });
    const kinds = decisions.map((d) => {
      const after = (d.after ?? {}) as Record<string, unknown>;
      return { kind: after.escalated === true ? ("ESCALATED" as const) : ("FIXED" as const) };
    });
    if (activeEscalation(kinds, true)) throw new AdminError(ALREADY_ESCALATED);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "question_report",
      entityId: questionId,
      facultyId,
      after: { escalated: true, note: note.trim(), count: open.length, reportIds: open.map((r) => r.id) },
    });
    return { count: open.length };
  });
}

/** G5: the admin checked a suspect question and its correction is right. Hidden until the question changes. */
export async function markCorrectionChecked(actor: Actor, facultyId: string, questionId: string, suspect: SuspectInfo | null): Promise<void> {
  await handledQuestion(actor, facultyId, questionId);
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "question",
      entityId: questionId,
      facultyId,
      after: { suspectChecked: true, ...(suspect ? { label: suspect.label, share: suspect.share, total: suspect.total } : {}) },
    }),
  );
}
