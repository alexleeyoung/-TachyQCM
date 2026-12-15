import "server-only";

import { cache } from "react";

import { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/lib/auth/roles";
import { banText, commentStatus, isBanned, isRepeatSpam, REPEAT_ERROR, shouldAutoHide, type CommentReportReason } from "@/lib/comments/moderation";
import {
  checkCommentBody,
  commentsOpenTo,
  COMMENTS_PAGE,
  decodeCursor,
  encodeCursor,
  topLevel,
  type CommentSort,
} from "@/lib/comments/rules";
import { reputationLevel } from "@/lib/comments/reputation";
import { badgeFor, isBeforeCorrection, REPLIES_PAGE, threadOf } from "@/lib/comments/thread";
import { levelShort } from "@/lib/faculty/labels";
import { authorTag } from "@/lib/faculty/visits";
import { canEditQuestion } from "@/lib/permissions";
import { IDENTITY_SELECT, publicIdentity } from "@/lib/profile/identity";
import { replyRecipients } from "@/lib/notifications/rules";
import { prisma } from "@/lib/prisma";
import { ensureHandle } from "@/server/handles";
import { notify } from "@/server/notifications";
import { loadOwnedSession } from "@/server/player";
import { loadStaffFacultyIds } from "@/server/staff-faculties";
import { getHomeFaculties } from "@/server/visits";
import type { CommentPage, CommentView, ListCommentsInput, ListRepliesInput, ReplyPage } from "@/types/comments";

// Comments under a question (comments part 1). A student reads and writes the comments of a
// question only once it is corrected for them (no spoilers): the question is in one of their
// own sessions, of a year they can still open, and its correction may be shown (practice:
// answered; exam: session finished).
//
// Moderation (comments part 2): a hidden comment (by the alerts or by a moderator) is shown to
// its author only, with its state; a comment deleted by a moderator too (its author reads why).
// Banned students read and vote but can't post.
//
// Replies (comments part 3): one level. A reply to a reply attaches to the same parent. A
// top-level comment that is gone but still has public replies stays as "Commentaire supprimé"
// (no text, no author) so its replies keep their place. The team's pinned comment comes first.

export type CommentFailureReason =
  | "not-found"
  | "locked"
  | "not-corrected"
  | "disabled"
  | "unverified"
  | "own-vote"
  | "invalid-body"
  | "banned"
  | "own-report"
  | "removed"
  | "parent-gone";
export type CommentFailure = { ok: false; reason: CommentFailureReason; error?: string };

// ------------------------------------------------------------
// Who may use comments (C8: COMMENTS_ACCESS=all opens them to every student)
// ------------------------------------------------------------

function accessConfig() {
  return { mode: process.env.COMMENTS_ACCESS, betaEmails: process.env.COMMENTS_BETA_EMAILS };
}

async function loadCommenter(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, email: true, emailVerified: true, commentBannedUntil: true },
  });
}

/** Comments are on for this user (one read only in beta mode, cached per request). */
export const commentsEnabledFor = cache(async (userId: string): Promise<boolean> => {
  const config = accessConfig();
  if (config.mode === "all") return true;
  const user = await loadCommenter(userId);
  return user !== null && commentsOpenTo(user, config);
});

/** Comment counts of questions (comments and replies everyone sees), for the correction payloads. */
export async function countComments(questionIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (questionIds.length === 0) return counts;
  const rows = await prisma.questionComment.groupBy({
    by: ["questionId"],
    where: { questionId: { in: questionIds }, deletedAt: null, hiddenAt: null },
    _count: { _all: true },
  });
  for (const r of rows) counts.set(r.questionId, r._count._all);
  return counts;
}

/** Counts for the corrected questions of a user, or null when comments are off for them. */
export async function commentCountsFor(userId: string, questionIds: string[]): Promise<Map<string, number> | null> {
  if (questionIds.length === 0) return new Map(); // nothing corrected: no query at all
  if (!(await commentsEnabledFor(userId))) return null;
  return countComments(questionIds);
}

// ------------------------------------------------------------
// Guard: the question is corrected for this student
// ------------------------------------------------------------

interface Corrected {
  ok: true;
  facultyId: string;
  /** Author of the question (sub admins moderate the comments of their own questions; badge). */
  questionAuthorId: string | null;
  /** Latest change of the correct options ("Avant la modification de la correction"). */
  correctionChangedAt: Date | null;
}

async function correctedFor(userId: string, sessionId: string, questionId: string): Promise<Corrected | CommentFailure> {
  const [enabled, owned] = await Promise.all([commentsEnabledFor(userId), loadOwnedSession(userId, sessionId)]);
  if (!enabled) return { ok: false, reason: "disabled" };
  if (!owned) return { ok: false, reason: "not-found" };
  if (owned.locked) return { ok: false, reason: "locked" };
  const sq = await prisma.sessionQuestion.findUnique({
    where: { sessionId_questionId: { sessionId, questionId } },
    select: { answeredAt: true, question: { select: { deletedAt: true, createdById: true, correctionChangedAt: true } } },
  });
  if (!sq || sq.question.deletedAt) return { ok: false, reason: "not-found" };
  const { session } = owned;
  const revealed = session.completedAt !== null || (session.timing === "PRACTICE" && sq.answeredAt !== null);
  if (!revealed) return { ok: false, reason: "not-corrected" };
  return {
    ok: true,
    facultyId: session.facultyYear.facultyId,
    questionAuthorId: sq.question.createdById,
    correctionChangedAt: sq.question.correctionChangedAt,
  };
}

const GUARD_SELECT = {
  id: true,
  userId: true,
  questionId: true,
  parentId: true,
  replyCount: true,
  hiddenAt: true,
  hiddenById: true,
  deletedAt: true,
} as const;

/**
 * A comment the student can see, and the guard on its question. Others' comments must be
 * public (not hidden, not deleted); one's own may be hidden by the alerts (`removed` = hidden
 * or deleted by a moderator: nothing more can be done on it).
 */
async function commentFor(userId: string, sessionId: string, commentId: string) {
  const comment = await prisma.questionComment.findUnique({ where: { id: commentId }, select: GUARD_SELECT });
  if (!comment) return { ok: false as const, reason: "not-found" as const };
  const status = commentStatus(comment);
  const mine = comment.userId === userId;
  if (mine ? status === "deleted" && !comment.hiddenById : status !== "visible") return { ok: false as const, reason: "not-found" as const };
  const guard = await correctedFor(userId, sessionId, comment.questionId);
  if (!guard.ok) return guard;
  return { ok: true as const, comment, status, guard };
}

/**
 * replyCount = the parent's public replies, recomputed from the rows in the caller's
 * transaction (posting, deleting, hiding or showing a reply all go through it).
 */
export async function syncReplyCount(tx: Prisma.TransactionClient, parentId: string): Promise<void> {
  await tx.$executeRaw`
    UPDATE question_comments p
    SET reply_count = (SELECT COUNT(*)::int FROM question_comments r
                       WHERE r.parent_id = p.id AND r.deleted_at IS NULL AND r.hidden_at IS NULL)
    WHERE p.id = ${parentId}`;
}

// ------------------------------------------------------------
// Reading
// ------------------------------------------------------------

const COMMENT_SELECT = {
  id: true,
  userId: true,
  body: true,
  upCount: true,
  createdAt: true,
  editedAt: true,
  hiddenAt: true,
  hiddenById: true,
  hiddenReason: true,
  deletedAt: true,
  parentId: true,
  replyCount: true,
  pinnedAt: true,
  user: { select: { ...IDENTITY_SELECT, role: true, handle: true } },
} satisfies Prisma.QuestionCommentSelect;

type CommentRow = Prisma.QuestionCommentGetPayload<{ select: typeof COMMENT_SELECT }>;

/** Level shown next to each author: their highest running level in the faculty (students only). */
export async function authorLevels(authorIds: string[], facultyId: string, now: Date): Promise<Map<string, string>> {
  const levels = new Map<string, string>();
  if (authorIds.length === 0) return levels;
  const subs = await prisma.subscription.findMany({
    where: {
      userId: { in: authorIds },
      startsAt: { lte: now },
      expiresAt: { gt: now },
      facultyYear: { facultyId },
    },
    select: { userId: true, facultyYear: { select: { studyYear: { select: { slug: true, name: true, sortOrder: true } } } } },
  });
  const byUser = new Map<string, { slug: string; name: string; sortOrder: number }[]>();
  for (const s of subs) byUser.set(s.userId, [...(byUser.get(s.userId) ?? []), s.facultyYear.studyYear]);
  for (const [userId, list] of byUser) {
    const best = topLevel(list);
    if (best) levels.set(userId, levelShort(best));
  }
  return levels;
}

/**
 * The tag next to an author (V8 + owner rule of 2026-12-15): their level here, else
 * "Visiteur · Oran" when their home faculty is another one; nothing for staff (team badge).
 * Shared by comments and the profile card.
 */
export function authorTagOf(
  userId: string,
  staff: boolean,
  levels: Map<string, string>,
  homes: Map<string, { id: string; name: string }>,
  facultyId: string,
): { level: string | null; visitor: string | null } {
  const home = homes.get(userId);
  return authorTag({ staff, level: levels.get(userId) ?? null, homeFacultyId: home?.id ?? null, homeFacultyName: home?.name ?? null }, facultyId);
}

/**
 * ▲ received by each user on their public comments and replies in this faculty (part 4:
 * reputation). One grouped query over their comments (index on user_id).
 */
export async function receivedUps(userIds: string[], facultyId: string): Promise<Map<string, number>> {
  const ups = new Map<string, number>();
  if (userIds.length === 0) return ups;
  const rows = await prisma.$queryRaw<{ userId: string; ups: number }[]>`
    SELECT c.user_id AS "userId", COALESCE(SUM(c.up_count), 0)::int AS ups
    FROM question_comments c
    JOIN questions q ON q.id = c.question_id
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    WHERE c.user_id = ANY(${userIds}::text[]) AND fy.faculty_id = ${facultyId}
      AND c.deleted_at IS NULL AND c.hidden_at IS NULL
    GROUP BY c.user_id`;
  for (const r of rows) ups.set(r.userId, r.ups);
  return ups;
}

/** Sub admins among the authors who work on this faculty (the team badge). */
async function teamSubAdmins(rows: CommentRow[], facultyId: string): Promise<Set<string>> {
  const ids = [...new Set(rows.filter((r) => r.user.role === "SUB_ADMIN").map((r) => r.userId))];
  if (ids.length === 0) return new Set();
  const staff = await prisma.staffFaculty.findMany({ where: { userId: { in: ids }, facultyId }, select: { userId: true } });
  return new Set(staff.map((s) => s.userId));
}

interface ViewContext {
  viewerId: string;
  guard: Corrected;
  voted: Set<string>;
  reported: Set<string>;
  levels: Map<string, string>;
  /** Home faculty of each author (cross-faculty part 2: "Visiteur · Oran"). */
  homes: Map<string, { id: string; name: string }>;
  team: Set<string>;
  ups: Map<string, number>;
}

/**
 * The author sees their own hidden comment with its state; anyone else only reaches a
 * non-public top-level comment because it has replies, and gets the placeholder.
 */
function viewStatus(row: CommentRow, viewerId: string): CommentView["status"] {
  const status = commentStatus(row);
  if (status === "visible") return "visible";
  const mine = row.userId === viewerId;
  if (mine && status === "pending") return "pending";
  if (mine && row.hiddenById) return "removed";
  return "deleted";
}

const PLACEHOLDER_AUTHOR = { handle: null, name: "", initials: "", avatarUrl: null, avatarClass: "", level: null, visitor: null };
const NO_BADGES = { team: false, questionAuthor: false };

function toView(row: CommentRow, ctx: ViewContext): CommentView {
  const status = viewStatus(row, ctx.viewerId);
  const base = { id: row.id, parentId: row.parentId, replyCount: row.replyCount, createdAt: row.createdAt.toISOString() };
  if (status === "deleted") {
    return {
      ...base,
      body: "",
      upCount: 0,
      votedByMe: false,
      reportedByMe: false,
      mine: false,
      editedAt: null,
      status,
      removedReason: null,
      author: PLACEHOLDER_AUTHOR,
      pinned: false,
      reputation: null,
      badges: NO_BADGES,
      beforeCorrection: null,
    };
  }
  const { guard } = ctx;
  const badges = badgeFor(
    { id: row.userId, role: row.user.role, staffFacultyIds: ctx.team.has(row.userId) ? [guard.facultyId] : [] },
    { createdById: guard.questionAuthorId },
    guard.facultyId,
  );
  const staff = row.user.role !== "USER";
  return {
    ...base,
    body: row.body,
    upCount: row.upCount,
    votedByMe: ctx.voted.has(row.id),
    reportedByMe: ctx.reported.has(row.id),
    mine: row.userId === ctx.viewerId,
    editedAt: row.editedAt?.toISOString() ?? null,
    status,
    removedReason: status === "removed" ? row.hiddenReason : null,
    author: {
      ...publicIdentity(row.user),
      handle: row.user.handle,
      ...authorTagOf(row.userId, staff, ctx.levels, ctx.homes, guard.facultyId),
    },
    pinned: row.pinnedAt !== null && status === "visible",
    reputation: staff ? null : reputationLevel(ctx.ups.get(row.userId) ?? 0),
    badges,
    beforeCorrection: isBeforeCorrection(row.createdAt, guard.correctionChangedAt) ? guard.correctionChangedAt!.toISOString() : null,
  };
}

async function toViews(rows: CommentRow[], viewerId: string, guard: Corrected): Promise<CommentView[]> {
  const ids = rows.map((r) => r.id);
  const authorIds = [...new Set(rows.map((r) => r.userId))];
  const [votes, reports, levels, team, ups, homes] = await Promise.all([
    ids.length ? prisma.commentVote.findMany({ where: { userId: viewerId, commentId: { in: ids } }, select: { commentId: true } }) : [],
    ids.length ? prisma.commentReport.findMany({ where: { userId: viewerId, commentId: { in: ids } }, select: { commentId: true } }) : [],
    authorLevels(authorIds, guard.facultyId, new Date()),
    teamSubAdmins(rows, guard.facultyId),
    receivedUps(authorIds, guard.facultyId),
    getHomeFaculties(authorIds),
  ]);
  const ctx: ViewContext = {
    viewerId,
    guard,
    voted: new Set(votes.map((v) => v.commentId)),
    reported: new Set(reports.map((r) => r.commentId)),
    levels,
    homes,
    team,
    ups,
  };
  return rows.map((r) => toView(r, ctx));
}

/** Public comments, plus the viewer's own hidden ones and the ones a moderator removed (so they read why). */
function visibleTo(viewerId: string): Prisma.QuestionCommentWhereInput {
  return {
    OR: [
      { deletedAt: null, hiddenAt: null },
      { userId: viewerId, OR: [{ deletedAt: null }, { hiddenById: { not: null } }] },
    ],
  };
}

const PUBLIC: Prisma.QuestionCommentWhereInput = { deletedAt: null, hiddenAt: null };

function pageWhere(viewerId: string, questionId: string, sort: CommentSort, cursor: string | null, focusRootId: string | null): Prisma.QuestionCommentWhereInput {
  const and: Prisma.QuestionCommentWhereInput[] = [
    // A gone comment with public replies stays as the "Commentaire supprimé" placeholder
    { OR: [visibleTo(viewerId), { replyCount: { gt: 0 } }] },
    // The pinned comment is served apart, on the first page
    { NOT: { pinnedAt: { not: null }, ...PUBLIC } },
  ];
  // The discussion page's focused thread too (part 4), on every page so it never shows twice
  if (focusRootId) and.push({ id: { not: focusRootId } });
  const c = decodeCursor(cursor);
  if (c) {
    const at = new Date(c.at);
    const afterInDate: Prisma.QuestionCommentWhereInput = { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: c.id } }] };
    and.push(sort === "recent" ? afterInDate : { OR: [{ upCount: { lt: c.up } }, { upCount: c.up, ...afterInDate }] });
  }
  return { questionId, parentId: null, AND: and };
}

function pageOrder(sort: CommentSort): Prisma.QuestionCommentOrderByWithRelationInput[] {
  const byDate: Prisma.QuestionCommentOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];
  return sort === "recent" ? byDate : [{ upCount: "desc" }, ...byDate];
}

/** Staff in the player: admins moderate every comment; sub admins those of their own questions in their faculties. */
async function canModerateHere(user: { id: string; role: Role }, guard: Corrected): Promise<boolean> {
  if (user.role === "USER") return false;
  if (!canEditQuestion(user, guard.questionAuthorId)) return false;
  if (user.role === "ADMIN") return true;
  return (await loadStaffFacultyIds(user)).includes(guard.facultyId);
}

/**
 * One page of a question's top-level comments ("Les plus utiles": most votes, then newest;
 * "Récents": newest), the team's pinned comment first on the first page.
 */
export async function listComments(userId: string, input: ListCommentsInput): Promise<({ ok: true } & CommentPage) | CommentFailure> {
  const [guard, focus] = await Promise.all([
    correctedFor(userId, input.sessionId, input.questionId),
    input.focusId ? resolveFocus(userId, input.questionId, input.focusId) : null,
  ]);
  if (!guard.ok) return guard;
  const focusRootId = focus?.root.id ?? null;
  const [rows, pinned, total, viewer] = await Promise.all([
    prisma.questionComment.findMany({
      where: pageWhere(userId, input.questionId, input.sort, input.cursor, focusRootId),
      orderBy: pageOrder(input.sort),
      take: COMMENTS_PAGE + 1,
      select: COMMENT_SELECT,
    }),
    input.cursor
      ? null
      : prisma.questionComment.findFirst({ where: { questionId: input.questionId, parentId: null, pinnedAt: { not: null }, ...PUBLIC }, select: COMMENT_SELECT }),
    prisma.questionComment.count({ where: { questionId: input.questionId, ...PUBLIC } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true, commentBannedUntil: true } }),
  ]);
  const page = rows.slice(0, COMMENTS_PAGE);
  const last = page[page.length - 1];
  const nextCursor =
    rows.length > COMMENTS_PAGE && last ? encodeCursor({ up: last.upCount, at: last.createdAt.toISOString(), id: last.id }) : null;
  // First page: the pinned comment, then the focused thread (when it isn't the pinned one)
  const first: CommentRow[] = [];
  if (!input.cursor) {
    if (pinned) first.push(pinned);
    if (focus && focus.root.id !== pinned?.id) first.push(focus.root);
  }
  const [comments, canModerate] = await Promise.all([
    toViews([...first, ...page], userId, guard),
    canModerateHere({ id: userId, role: viewer.role }, guard),
  ]);
  const banned = isBanned(viewer.commentBannedUntil, new Date());
  return {
    ok: true,
    comments,
    nextCursor,
    total,
    canModerate,
    bannedUntil: banned ? viewer.commentBannedUntil!.toISOString() : null,
    focus: focus ? { rootId: focus.root.id, replyId: focus.replyId } : null,
  };
}

/**
 * The discussion page's comment (part 4): a top-level comment, or a reply whose thread is put
 * first. Only what the viewer may see (public, their own, or a placeholder with replies).
 */
async function resolveFocus(viewerId: string, questionId: string, focusId: string): Promise<{ root: CommentRow; replyId: string | null } | null> {
  const target = await prisma.questionComment.findFirst({
    where: { id: focusId, questionId, AND: [{ OR: [visibleTo(viewerId), { replyCount: { gt: 0 } }] }] },
    select: COMMENT_SELECT,
  });
  if (!target) return null;
  if (!target.parentId) return { root: target, replyId: null };
  const root = await prisma.questionComment.findFirst({
    where: { id: target.parentId, AND: [{ OR: [visibleTo(viewerId), { replyCount: { gt: 0 } }] }] },
    select: COMMENT_SELECT,
  });
  return root ? { root, replyId: target.id } : null;
}

/** Replies of a top-level comment, oldest first, REPLIES_PAGE at a time. */
export async function listReplies(userId: string, input: ListRepliesInput): Promise<({ ok: true } & ReplyPage) | CommentFailure> {
  const parent = await prisma.questionComment.findUnique({ where: { id: input.parentId }, select: { questionId: true, parentId: true } });
  if (!parent || parent.parentId) return { ok: false, reason: "not-found" };
  const guard = await correctedFor(userId, input.sessionId, parent.questionId);
  if (!guard.ok) return guard;
  const and: Prisma.QuestionCommentWhereInput[] = [visibleTo(userId)];
  const c = decodeCursor(input.cursor);
  if (c) {
    const at = new Date(c.at);
    and.push({ OR: [{ createdAt: { gt: at } }, { createdAt: at, id: { gt: c.id } }] });
  }
  const rows = await prisma.questionComment.findMany({
    where: { parentId: input.parentId, AND: and },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: REPLIES_PAGE + 1,
    select: COMMENT_SELECT,
  });
  const page = rows.slice(0, REPLIES_PAGE);
  const last = page[page.length - 1];
  const nextCursor = rows.length > REPLIES_PAGE && last ? encodeCursor({ up: 0, at: last.createdAt.toISOString(), id: last.id }) : null;
  return { ok: true, replies: await toViews(page, userId, guard), nextCursor };
}

// ------------------------------------------------------------
// Writing
// ------------------------------------------------------------

export type CommentOutcome = { ok: true; comment: CommentView } | CommentFailure;

const HOUR_MS = 60 * 60 * 1000;
/** Latest replies read to find who already replied in a thread (deduplicated by replyRecipients). */
const THREAD_SCAN = 200;

/** An admin, or a sub admin of this faculty: their replies notify as "L'équipe TachyQCM". */
async function isTeamMember(userId: string, facultyId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
  if (!user || user.role === "USER") return false;
  if (user.role === "ADMIN") return true;
  return (await loadStaffFacultyIds(user)).includes(facultyId);
}

/** Content rules, verified email, ban and copy-paste spam: shared by comments and replies. */
async function checkWriter(userId: string, rawBody: string): Promise<{ ok: true; body: string } | CommentFailure> {
  const checked = checkCommentBody(rawBody);
  if (!checked.ok) return { ok: false, reason: "invalid-body", error: checked.error };
  const now = new Date();
  const [user, sameBody] = await Promise.all([
    loadCommenter(userId),
    // Copy-paste spam (M4): deleted copies count too, so posting and deleting doesn't get around it
    prisma.questionComment.count({ where: { userId, body: checked.body, createdAt: { gte: new Date(now.getTime() - HOUR_MS) } } }),
  ]);
  if (!user?.emailVerified) return { ok: false, reason: "unverified" };
  if (isBanned(user.commentBannedUntil, now)) return { ok: false, reason: "banned", error: banText(user.commentBannedUntil!) };
  if (isRepeatSpam(sameBody)) return { ok: false, reason: "invalid-body", error: REPEAT_ERROR };
  return { ok: true, body: checked.body };
}

export async function postComment(userId: string, input: { sessionId: string; questionId: string; body: string }): Promise<CommentOutcome> {
  const guard = await correctedFor(userId, input.sessionId, input.questionId);
  if (!guard.ok) return guard;
  const writer = await checkWriter(userId, input.body);
  if (!writer.ok) return writer;
  await ensureHandle(userId); // part 6: the profile the comment links to
  const row = await prisma.questionComment.create({
    data: { questionId: input.questionId, userId, body: writer.body },
    select: COMMENT_SELECT,
  });
  const [view] = await toViews([row], userId, guard);
  return { ok: true, comment: view! };
}

/**
 * Reply to a comment or to a reply (R1). Replying to a reply attaches to its parent (one level).
 * The parent must be public (not deleted, not hidden); same rules as a comment otherwise.
 */
export async function postReply(userId: string, input: { sessionId: string; parentId: string; body: string }): Promise<CommentOutcome> {
  const target = await prisma.questionComment.findUnique({ where: { id: input.parentId }, select: { id: true, parentId: true } });
  if (!target) return { ok: false, reason: "not-found" };
  const rootId = threadOf(target);
  const root = await prisma.questionComment.findUnique({
    where: { id: rootId },
    select: { questionId: true, parentId: true, deletedAt: true, hiddenAt: true, userId: true },
  });
  if (!root || root.parentId) return { ok: false, reason: "not-found" };
  const guard = await correctedFor(userId, input.sessionId, root.questionId);
  if (!guard.ok) return guard;
  if (root.deletedAt || root.hiddenAt) return { ok: false, reason: "parent-gone" };
  const [writer, team] = await Promise.all([checkWriter(userId, input.body), isTeamMember(userId, guard.facultyId)]);
  if (!writer.ok) return writer;
  await ensureHandle(userId);
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.questionComment.create({
      data: { questionId: root.questionId, parentId: rootId, userId, body: writer.body },
      select: { id: true },
    });
    await syncReplyCount(tx, rootId);
    // Part 4: the comment's author, and the people who already replied in the thread
    const earlier = await tx.questionComment.findMany({
      where: { parentId: rootId, id: { not: created.id }, ...PUBLIC },
      orderBy: { createdAt: "desc" },
      take: THREAD_SCAN,
      select: { userId: true },
    });
    await notify(
      tx,
      { actorId: userId, commentId: rootId, replyId: created.id, questionId: root.questionId, facultyId: guard.facultyId },
      replyRecipients({ replierId: userId, rootAuthorId: root.userId, participantIds: earlier.map((e) => e.userId), team }),
    );
    return tx.questionComment.findUniqueOrThrow({ where: { id: created.id }, select: COMMENT_SELECT });
  });
  const [view] = await toViews([row], userId, guard);
  return { ok: true, comment: view! };
}

/** Own comment or reply, any time (owner decision), unless a moderator removed it. Votes received stay. */
export async function editComment(userId: string, input: { sessionId: string; commentId: string; body: string }): Promise<CommentOutcome> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  if (found.comment.userId !== userId) return { ok: false, reason: "not-found" };
  if (found.comment.hiddenById) return { ok: false, reason: "removed" };
  const checked = checkCommentBody(input.body);
  if (!checked.ok) return { ok: false, reason: "invalid-body", error: checked.error };
  const updated = await prisma.questionComment.updateManyAndReturn({
    where: { id: input.commentId, userId, deletedAt: null, hiddenById: null },
    data: { body: checked.body, editedAt: new Date() },
    select: COMMENT_SELECT,
  });
  if (updated.length === 0) return { ok: false, reason: "not-found" };
  const [view] = await toViews(updated, userId, found.guard);
  return { ok: true, comment: view! };
}

/**
 * Own comment or reply, any time (soft delete), unless a moderator removed it. A top-level
 * comment with replies stays as "Commentaire supprimé" (`placeholder`); a reply updates its
 * parent's count in the same transaction.
 */
export async function deleteComment(
  userId: string,
  input: { sessionId: string; commentId: string },
): Promise<{ ok: true; placeholder: boolean } | CommentFailure> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  const { comment } = found;
  if (comment.userId !== userId) return { ok: false, reason: "not-found" };
  if (comment.hiddenById) return { ok: false, reason: "removed" };
  const deleted = await prisma.$transaction(async (tx) => {
    const result = await tx.questionComment.updateMany({
      where: { id: input.commentId, userId, deletedAt: null, hiddenById: null },
      data: { deletedAt: new Date() },
    });
    if (result.count === 1 && comment.parentId) await syncReplyCount(tx, comment.parentId);
    return result.count;
  });
  return deleted === 1 ? { ok: true, placeholder: comment.parentId === null && comment.replyCount > 0 } : { ok: false, reason: "not-found" };
}

export type VoteOutcome = { ok: true; upCount: number; voted: boolean } | CommentFailure;

/**
 * "▲ Utile" on / off (comments and replies). The vote row and the counter change in one
 * transaction, and only when the row really changed, so a double tap counts once and upCount
 * always equals the vote rows.
 */
export async function voteComment(userId: string, input: { sessionId: string; commentId: string; voted: boolean }): Promise<VoteOutcome> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  if (found.comment.userId === userId) return { ok: false, reason: "own-vote" };
  const { commentId } = input;
  const upCount = await prisma.$transaction(async (tx) => {
    if (input.voted) {
      const added = await tx.commentVote.createMany({ data: [{ userId, commentId }], skipDuplicates: true });
      if (added.count === 1) {
        await tx.questionComment.update({ where: { id: commentId }, data: { upCount: { increment: 1 } } });
        // Part 4: the author hears of it (a vote undone keeps its notification; redone within 24 h, not twice)
        await notify(
          tx,
          { actorId: userId, commentId, questionId: found.comment.questionId, facultyId: found.guard.facultyId },
          [{ userId: found.comment.userId, kind: "COMMENT_UPVOTE" }],
        );
      }
    } else {
      const removed = await tx.commentVote.deleteMany({ where: { userId, commentId } });
      if (removed.count === 1) await tx.questionComment.update({ where: { id: commentId }, data: { upCount: { decrement: 1 } } });
    }
    const row = await tx.questionComment.findUniqueOrThrow({ where: { id: commentId }, select: { upCount: true } });
    return row.upCount;
  });
  return { ok: true, upCount, voted: input.voted };
}

export type ReportOutcome = { ok: true; already: boolean; hidden: boolean } | CommentFailure;

/**
 * "Signaler" someone else's comment or reply (M1): one alert per student and comment, counted
 * in the same transaction. At AUTO_HIDE_ALERTS open alerts (or one alert from a staff member)
 * it is hidden for everyone but its author, without any moderator.
 */
export async function reportComment(
  userId: string,
  input: { sessionId: string; commentId: string; reason: CommentReportReason; message: string | null },
): Promise<ReportOutcome> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  if (found.comment.userId === userId) return { ok: false, reason: "own-report" };
  const parentId = found.comment.parentId;
  const reporter = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const added = await tx.commentReport.createMany({
      data: [{ commentId: input.commentId, userId, reason: input.reason, message: input.message?.trim() || null }],
      skipDuplicates: true,
    });
    if (added.count === 0) return { ok: true as const, already: true, hidden: false };
    const comment = await tx.questionComment.update({
      where: { id: input.commentId },
      data: { reportCount: { increment: 1 } },
      select: { reportCount: true, hiddenAt: true },
    });
    if (comment.hiddenAt || !shouldAutoHide(comment.reportCount, reporter.role !== "USER")) return { ok: true as const, already: false, hidden: comment.hiddenAt !== null };
    await tx.questionComment.updateMany({ where: { id: input.commentId, hiddenAt: null }, data: { hiddenAt: now } });
    if (parentId) await syncReplyCount(tx, parentId);
    return { ok: true as const, already: false, hidden: true };
  });
}
