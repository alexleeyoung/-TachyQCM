import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { examAdminLabel, excerpt } from "@/lib/admin/exams";
import { likeContains } from "@/lib/admin/question-bank";
import { formFromSaved } from "@/lib/admin/question-form";
import {
  banUntil,
  COMMENT_LIST_SIZE,
  commentStatus,
  isBanned,
  sortQueueItems,
  type BanDuration,
  type CommentQueueState,
  type CommentReportReason,
  type CommentTab,
} from "@/lib/comments/moderation";
import { can, canEditQuestion } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { searchTerms } from "@/lib/sessions/exam-filters";
import { examLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { writeAudit } from "@/server/audit";
import { syncReplyCount } from "@/server/comments";
import { notify } from "@/server/notifications";
import { examOrders } from "@/server/admin/question-bank";
import type { Actor } from "@/server/admin/questions";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { assertStaffFaculty } from "@/server/staff-faculties";
import type { CommentDetail, DecisionResult, QueueCounts, QueueItem, QueueList } from "@/types/comment-moderation";

// Comments inbox of one faculty (comments part 2). A comment belongs to its question's faculty
// (question → exam → module → faculty year). Every read starts from `fy.faculty_id`; every write
// checks the comment's faculty, the staff member's assignment and (sub admins) that the question
// is theirs. Each decision writes one audit row (entity `comment`, with the faculty).

export const NOT_YOUR_COMMENT = "Tu ne peux modérer que les commentaires de tes propres questions.";
export const ALREADY_REMOVED = "Ce commentaire a déjà été retiré. La liste a été mise à jour.";
export const NOTHING_TO_KEEP = "Ce commentaire est déjà visible et sans signalement.";
export const CANT_BAN_STAFF = "Un membre de l'équipe ne peut pas être banni des commentaires.";
export const BAN_ADMIN_ONLY = "Seul un admin peut bannir des commentaires.";

export interface ModerationScope {
  /** Sub admins: only the comments of their own questions. */
  ownerId?: string | null;
}

const ownerCondition = (scope: ModerationScope) => (scope.ownerId ? Prisma.sql`AND q.created_by_id = ${scope.ownerId}` : Prisma.empty);

function tabCondition(tab: CommentTab): Prisma.Sql {
  switch (tab) {
    case "reported":
      return Prisma.sql`c.deleted_at IS NULL AND c.report_count > 0`;
    case "hidden":
      return Prisma.sql`c.deleted_at IS NULL AND c.hidden_at IS NOT NULL`;
    case "all":
      return Prisma.sql`c.deleted_at IS NULL`;
    case "handled":
      return Prisma.sql`(c.hidden_by_id IS NOT NULL OR EXISTS (SELECT 1 FROM comment_reports r WHERE r.comment_id = c.id AND r.status <> 'OPEN'))`;
  }
}

/** Level, module, exam, alert reason and search in the comment's text (every word, accents ignored). */
function filterConditions(tab: CommentTab, state: CommentQueueState): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  const { level, module, exam, reason } = state.filters;
  if (level.length > 0) parts.push(Prisma.sql`fy.id = ANY(${level})`);
  if (module.length > 0) parts.push(Prisma.sql`m.id = ANY(${module})`);
  if (exam.length > 0) parts.push(Prisma.sql`e.id = ANY(${exam})`);
  if (reason.length > 0) {
    const open = tab === "reported" ? Prisma.sql`AND r.status = 'OPEN'` : Prisma.empty;
    parts.push(Prisma.sql`EXISTS (SELECT 1 FROM comment_reports r WHERE r.comment_id = c.id AND r.reason::text = ANY(${reason}) ${open})`);
  }
  for (const term of searchTerms(state.q)) {
    parts.push(Prisma.sql`unaccent(lower(c.body)) LIKE unaccent(${likeContains(term)})`);
  }
  return parts.length > 0 ? Prisma.sql`AND ${Prisma.join(parts, " AND ")}` : Prisma.empty;
}

function tabOrder(tab: CommentTab): Prisma.Sql {
  if (tab === "reported") return Prisma.sql`(c.hidden_at IS NOT NULL) DESC, c.report_count DESC, rep.oldest ASC NULLS LAST, c.id`;
  if (tab === "all") return Prisma.sql`c.created_at DESC, c.id DESC`;
  return Prisma.sql`"handledAt" DESC NULLS LAST, c.id DESC`;
}

const FROM = Prisma.sql`
  FROM question_comments c
  JOIN users au ON au.id = c.user_id
  JOIN questions q ON q.id = c.question_id
  JOIN exams e ON e.id = q.exam_id
  JOIN modules m ON m.id = e.module_id
  JOIN faculty_years fy ON fy.id = m.faculty_year_id`;

// ------------------------------------------------------------
// Read: counts and the list
// ------------------------------------------------------------

/** Comments with open alerts, and hidden comments (not deleted). */
export async function getCommentTabCounts(facultyId: string, scope: ModerationScope = {}): Promise<QueueCounts> {
  const [row] = await prisma.$queryRaw<QueueCounts[]>`
    SELECT COUNT(*) FILTER (WHERE c.report_count > 0)::int AS reported,
           COUNT(*) FILTER (WHERE c.hidden_at IS NOT NULL)::int AS hidden
    ${FROM}
    WHERE fy.faculty_id = ${facultyId} AND q.deleted_at IS NULL AND c.deleted_at IS NULL ${ownerCondition(scope)}`;
  return row ?? { reported: 0, hidden: 0 };
}

interface QueueRow {
  id: string;
  body: string;
  authorName: string;
  createdAt: Date;
  hiddenAt: Date | null;
  hiddenById: string | null;
  deletedAt: Date | null;
  reportCount: number;
  upCount: number;
  isReply: boolean;
  reasons: Partial<Record<CommentReportReason, number>> | null;
  oldestReportAt: Date | null;
  handledAt: Date | null;
  questionId: string;
  examId: string;
  type: QueueItem["questionType"];
  inCase: boolean;
  examYear: number;
  period: ExamPeriod;
  moduleName: string;
  total: number;
}

/** One tab of the inbox, in priority order (first COMMENT_LIST_SIZE). */
export async function listCommentQueue(facultyId: string, tab: CommentTab, state: CommentQueueState, scope: ModerationScope = {}): Promise<QueueList> {
  const rows = await prisma.$queryRaw<QueueRow[]>`
    SELECT c.id, c.body, COALESCE(au.name, au.email) AS "authorName", c.created_at AS "createdAt",
           c.hidden_at AS "hiddenAt", c.hidden_by_id AS "hiddenById", c.deleted_at AS "deletedAt",
           c.report_count AS "reportCount", c.up_count AS "upCount", (c.parent_id IS NOT NULL) AS "isReply",
           rep.reasons, rep.oldest AS "oldestReportAt",
           ${tab === "hidden" ? Prisma.sql`c.hidden_at` : Prisma.sql`GREATEST(hr.at, CASE WHEN c.hidden_by_id IS NOT NULL THEN COALESCE(c.deleted_at, c.hidden_at) END)`} AS "handledAt",
           q.id AS "questionId", q.exam_id AS "examId", q.question_type::text AS type, (q.clinical_case_id IS NOT NULL) AS "inCase",
           e.exam_year AS "examYear", e.period::text AS period, m.name AS "moduleName",
           COUNT(*) OVER ()::int AS total
    ${FROM}
    LEFT JOIN LATERAL (
      SELECT json_object_agg(x.reason, x.n) AS reasons, MIN(x.oldest) AS oldest
      FROM (SELECT r.reason::text AS reason, COUNT(*)::int AS n, MIN(r.created_at) AS oldest
            FROM comment_reports r WHERE r.comment_id = c.id AND r.status = 'OPEN' GROUP BY 1) x
    ) rep ON TRUE
    LEFT JOIN LATERAL (SELECT MAX(r.handled_at) AS at FROM comment_reports r WHERE r.comment_id = c.id) hr ON TRUE
    WHERE fy.faculty_id = ${facultyId} AND q.deleted_at IS NULL AND ${tabCondition(tab)}
      ${ownerCondition(scope)} ${filterConditions(tab, state)}
    ORDER BY ${tabOrder(tab)}
    LIMIT ${COMMENT_LIST_SIZE}`;

  const { place } = await examOrders([...new Set(rows.map((r) => r.examId))]);
  const items = rows.map(
    (r): QueueItem => ({
      id: r.id,
      excerpt: excerpt(r.body, 160),
      authorName: r.authorName,
      status: commentStatus(r),
      reportCount: r.reportCount,
      reasons: r.reasons ?? {},
      upCount: r.upCount,
      isReply: r.isReply,
      createdAt: r.createdAt.toISOString(),
      oldestReportAt: r.oldestReportAt?.toISOString() ?? null,
      handledAt: r.handledAt?.toISOString() ?? null,
      questionId: r.questionId,
      questionLabel: `${examAdminLabel({ moduleName: r.moduleName, examYear: r.examYear, period: r.period })} · Q${place.get(r.questionId)?.number ?? 1}`,
      questionType: r.type,
      inCase: r.inCase,
    }),
  );
  return { items: sortQueueItems(tab, items), total: rows[0]?.total ?? 0 };
}

// ------------------------------------------------------------
// Read: one comment's detail
// ------------------------------------------------------------

const SIBLINGS = 20;

/** The comment, its alerts, the question as students see it with the correction, and the other comments. Null outside the scope. */
export async function getCommentDetail(facultyId: string, commentId: string, scope: ModerationScope = {}, now = new Date()): Promise<CommentDetail | null> {
  const comment = await prisma.questionComment.findFirst({
    where: {
      id: commentId,
      question: {
        deletedAt: null,
        exam: { module: { facultyYear: { facultyId } } },
        ...(scope.ownerId ? { createdById: scope.ownerId } : {}),
      },
    },
    select: {
      id: true,
      body: true,
      upCount: true,
      createdAt: true,
      editedAt: true,
      hiddenAt: true,
      hiddenById: true,
      hiddenReason: true,
      deletedAt: true,
      questionId: true,
      user: { select: { id: true, name: true, email: true, role: true, commentBannedUntil: true } },
      hiddenBy: { select: { name: true, email: true } },
      reports: {
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: {
          id: true,
          reason: true,
          message: true,
          status: true,
          createdAt: true,
          handledAt: true,
          user: { select: { id: true, name: true, email: true, role: true } },
          handledBy: { select: { name: true, email: true } },
        },
      },
      question: {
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
          course: { select: { name: true } },
          exam: { select: { examYear: true, period: true, kind: true, module: { select: { name: true } } } },
          options: { orderBy: { label: "asc" }, select: { label: true, text: true, isCorrect: true } },
        },
      },
    },
  });
  if (!comment) return null;
  const question = comment.question;

  const siblingWhere: Prisma.QuestionCommentWhereInput = {
    questionId: question.id,
    id: { not: comment.id },
    OR: [{ deletedAt: null }, { hiddenById: { not: null } }],
  };
  const [{ place, cases }, siblings, siblingsTotal] = await Promise.all([
    examOrders([question.examId]),
    prisma.questionComment.findMany({
      where: siblingWhere,
      orderBy: [{ upCount: "desc" }, { createdAt: "desc" }],
      take: SIBLINGS,
      select: { id: true, body: true, upCount: true, createdAt: true, hiddenAt: true, hiddenById: true, deletedAt: true, user: { select: { name: true, email: true } } },
    }),
    prisma.questionComment.count({ where: siblingWhere }),
  ]);

  const at = place.get(question.id) ?? { number: 1, total: 1, caseNumber: null, index: 0, caseSize: 0 };
  const kase = question.clinicalCaseId ? cases.get(question.clinicalCaseId) : undefined;
  const exam = { moduleName: question.exam.module.name, examYear: question.exam.examYear, period: question.exam.period, kind: question.exam.kind };
  const name = (u: { name: string | null; email: string } | null) => (u ? (u.name ?? u.email) : null);
  const banned = isBanned(comment.user.commentBannedUntil, now);

  return {
    id: comment.id,
    body: comment.body,
    status: commentStatus(comment),
    upCount: comment.upCount,
    createdAt: comment.createdAt.toISOString(),
    editedAt: comment.editedAt?.toISOString() ?? null,
    hiddenAt: comment.hiddenAt?.toISOString() ?? null,
    hiddenReason: comment.hiddenReason,
    hiddenByName: name(comment.hiddenBy),
    author: {
      id: comment.user.id,
      name: name(comment.user)!,
      staff: comment.user.role !== "USER",
      bannedUntil: banned ? comment.user.commentBannedUntil!.toISOString() : null,
    },
    alerts: comment.reports.map((r) => ({
      id: r.id,
      reason: r.reason,
      message: r.message,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      studentId: r.user.id,
      studentName: name(r.user)!,
      staff: r.user.role !== "USER",
      handledAt: r.handledAt?.toISOString() ?? null,
      handledByName: name(r.handledBy),
    })),
    question: {
      id: question.id,
      status: question.status,
      values: formFromSaved({ ...question, type: question.questionType }),
      number: at.number,
      total: at.total,
      courseName: question.course.name,
      examAdminLabel: examAdminLabel(exam),
      examStudentLabel: examLabel(exam),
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
    },
    siblings: siblings.map((s) => ({
      id: s.id,
      body: s.body,
      authorName: name(s.user)!,
      status: commentStatus(s),
      upCount: s.upCount,
      createdAt: s.createdAt.toISOString(),
    })),
    siblingsTotal,
  };
}

// ------------------------------------------------------------
// Write: decisions
// ------------------------------------------------------------

/** A comment of this faculty the actor may moderate (admins: all; sub admins: their own questions' in their faculties). */
async function moderatedComment(actor: Actor, facultyId: string, commentId: string) {
  await assertStaffFaculty(actor, facultyId);
  const comment = await prisma.questionComment.findFirst({
    where: { id: commentId, question: { deletedAt: null, exam: { module: { facultyYear: { facultyId } } } } },
    select: {
      id: true,
      body: true,
      userId: true,
      questionId: true,
      parentId: true,
      pinnedAt: true,
      hiddenAt: true,
      hiddenById: true,
      deletedAt: true,
      user: { select: { role: true } },
      question: { select: { createdById: true } },
    },
  });
  if (!comment) throw new AdminError(NOT_IN_FACULTY);
  if (!canEditQuestion(actor, comment.question.createdById)) throw new AdminError(NOT_YOUR_COMMENT);
  return comment;
}

/** What the audit row keeps of the comment (its author's id is resolved to a name by the log). */
const auditSnapshot = (c: { body: string; userId: string; hiddenAt: Date | null; hiddenById: string | null; deletedAt: Date | null }) => ({
  userId: c.userId,
  comment: excerpt(c.body, 120),
  status: commentStatus(c),
});

/** Garder: open alerts rejected, the comment shown again (also when a moderator had hidden it). */
export async function keepComment(actor: Actor, facultyId: string, commentId: string, now = new Date()): Promise<DecisionResult> {
  const comment = await moderatedComment(actor, facultyId, commentId);
  if (comment.deletedAt) throw new AdminError(ALREADY_REMOVED);
  return prisma.$transaction(async (tx) => {
    const closed = await tx.commentReport.updateMany({
      where: { commentId, status: "OPEN" },
      data: { status: "REJECTED", handledById: actor.id, handledAt: now },
    });
    const shown = await tx.questionComment.updateMany({
      where: { id: commentId, deletedAt: null },
      data: { hiddenAt: null, hiddenById: null, hiddenReason: null, reportCount: 0 },
    });
    if (shown.count === 0) throw new AdminError(ALREADY_REMOVED);
    if (closed.count === 0 && !comment.hiddenAt) throw new AdminError(NOTHING_TO_KEEP);
    if (comment.parentId) await syncReplyCount(tx, comment.parentId);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "comment",
      entityId: commentId,
      facultyId,
      before: auditSnapshot(comment),
      after: { userId: comment.userId, moderation: "kept", alerts: closed.count },
    });
    return { commentId, alerts: closed.count };
  });
}

/** Masquer (with a reason) or Supprimer (soft delete, also hidden): open alerts accepted. Its author reads the reason. */
async function removeComment(actor: Actor, facultyId: string, commentId: string, reason: CommentReportReason, kind: "hidden" | "deleted", now: Date): Promise<DecisionResult> {
  const comment = await moderatedComment(actor, facultyId, commentId);
  if (comment.deletedAt || (kind === "hidden" && comment.hiddenById)) throw new AdminError(ALREADY_REMOVED);
  return prisma.$transaction(async (tx) => {
    const removed = await tx.questionComment.updateMany({
      where: { id: commentId, deletedAt: null, ...(kind === "hidden" ? { hiddenById: null } : {}) },
      data: { hiddenAt: now, hiddenById: actor.id, hiddenReason: reason, reportCount: 0, ...(kind === "deleted" ? { deletedAt: now } : {}) },
    });
    if (removed.count === 0) throw new AdminError(ALREADY_REMOVED);
    if (comment.parentId) await syncReplyCount(tx, comment.parentId);
    const closed = await tx.commentReport.updateMany({
      where: { commentId, status: "OPEN" },
      data: { status: "ACCEPTED", handledById: actor.id, handledAt: now },
    });
    // Part 4: its author reads why
    await notify(
      tx,
      { actorId: actor.id, commentId, questionId: comment.questionId, facultyId },
      [{ userId: comment.userId, kind: "COMMENT_REMOVED" }],
      now,
    );
    await writeAudit(tx, {
      actorId: actor.id,
      action: kind === "deleted" ? "DELETE" : "UPDATE",
      entityType: "comment",
      entityId: commentId,
      facultyId,
      before: auditSnapshot(comment),
      after: { userId: comment.userId, moderation: kind, reason, alerts: closed.count },
    });
    return { commentId, alerts: closed.count };
  });
}

export function hideComment(actor: Actor, facultyId: string, commentId: string, reason: CommentReportReason, now = new Date()): Promise<DecisionResult> {
  return removeComment(actor, facultyId, commentId, reason, "hidden", now);
}

export function deleteCommentByStaff(actor: Actor, facultyId: string, commentId: string, reason: CommentReportReason, now = new Date()): Promise<DecisionResult> {
  return removeComment(actor, facultyId, commentId, reason, "deleted", now);
}

export const PIN_TOP_LEVEL_ONLY = "Seul un commentaire (pas une réponse) peut être épinglé.";
export const PIN_VISIBLE_ONLY = "Ce commentaire n'est pas visible des étudiants : il ne peut pas être épinglé.";
export const NOT_PINNED = "Ce commentaire n'est plus épinglé.";
export const PIN_CONFLICT = "Un autre commentaire vient d'être épinglé. Recharge les commentaires.";

/**
 * Épingler (R3): one pinned comment per question, shown first whatever the sort; pinning
 * another one unpins the first. Admins on every question; sub admins on their own questions in
 * their faculties. One audit row (the replaced pin is named in it).
 */
export async function pinComment(actor: Actor, facultyId: string, commentId: string, now = new Date()): Promise<{ commentId: string; replacedId: string | null }> {
  const comment = await moderatedComment(actor, facultyId, commentId);
  if (comment.parentId) throw new AdminError(PIN_TOP_LEVEL_ONLY);
  if (commentStatus(comment) !== "visible") throw new AdminError(PIN_VISIBLE_ONLY);
  try {
    return await prisma.$transaction(async (tx) => {
      const previous = await tx.questionComment.findFirst({
        where: { questionId: comment.questionId, pinnedAt: { not: null }, id: { not: commentId } },
        select: { id: true },
      });
      if (previous) await tx.questionComment.update({ where: { id: previous.id }, data: { pinnedAt: null, pinnedById: null } });
      const pinned = await tx.questionComment.updateMany({
        where: { id: commentId, deletedAt: null, hiddenAt: null },
        data: { pinnedAt: now, pinnedById: actor.id },
      });
      if (pinned.count === 0) throw new AdminError(PIN_VISIBLE_ONLY);
      await notify(
        tx,
        { actorId: actor.id, commentId, questionId: comment.questionId, facultyId },
        [{ userId: comment.userId, kind: "COMMENT_PINNED" }],
        now,
      );
      await writeAudit(tx, {
        actorId: actor.id,
        action: "UPDATE",
        entityType: "comment",
        entityId: commentId,
        facultyId,
        before: { ...auditSnapshot(comment), pinned: comment.pinnedAt !== null },
        after: { userId: comment.userId, moderation: "pinned", replacedId: previous?.id ?? null },
      });
      return { commentId, replacedId: previous?.id ?? null };
    });
  } catch (error) {
    // Two pins at the same instant: the partial unique index keeps one
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AdminError(PIN_CONFLICT);
    throw error;
  }
}

/** Désépingler (R3), with its audit row. */
export async function unpinComment(actor: Actor, facultyId: string, commentId: string): Promise<{ commentId: string }> {
  const comment = await moderatedComment(actor, facultyId, commentId);
  if (!comment.pinnedAt) throw new AdminError(NOT_PINNED);
  return prisma.$transaction(async (tx) => {
    const unpinned = await tx.questionComment.updateMany({ where: { id: commentId, pinnedAt: { not: null } }, data: { pinnedAt: null, pinnedById: null } });
    if (unpinned.count === 0) throw new AdminError(NOT_PINNED);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "comment",
      entityId: commentId,
      facultyId,
      before: { ...auditSnapshot(comment), pinned: true },
      after: { userId: comment.userId, moderation: "unpinned" },
    });
    return { commentId };
  });
}

/**
 * Bannir des commentaires (M3, admins only): the comment's author can't post until then
 * (`null` lifts the ban). Reading and voting stay allowed. Staff are never banned.
 */
export async function banCommenter(actor: Actor, facultyId: string, commentId: string, duration: BanDuration | null, now = new Date()): Promise<{ bannedUntil: string | null }> {
  if (!can(actor.role, "comments.moderate")) throw new AdminError(BAN_ADMIN_ONLY);
  const comment = await moderatedComment(actor, facultyId, commentId);
  if (comment.user.role !== "USER") throw new AdminError(CANT_BAN_STAFF);
  const until = duration ? banUntil(duration, now) : null;
  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({ where: { id: comment.userId }, select: { commentBannedUntil: true } });
    await tx.user.update({ where: { id: comment.userId }, data: { commentBannedUntil: until } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "comment",
      entityId: commentId,
      facultyId,
      before: { userId: comment.userId, bannedUntil: before.commentBannedUntil?.toISOString() ?? null },
      after: { userId: comment.userId, moderation: until ? "banned" : "unbanned", bannedUntil: until?.toISOString() ?? null, duration },
    });
    return { bannedUntil: until?.toISOString() ?? null };
  });
}
