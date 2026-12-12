import "server-only";

import { cache } from "react";

import { Prisma } from "@/generated/prisma/client";
import { avatarColor } from "@/lib/avatar";
import {
  checkCommentBody,
  commentsOpenTo,
  COMMENTS_PAGE,
  decodeCursor,
  displayName,
  encodeCursor,
  nameInitials,
  topLevel,
  type CommentSort,
} from "@/lib/comments/rules";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { loadOwnedSession } from "@/server/player";
import type { CommentPage, CommentView, ListCommentsInput } from "@/types/comments";

// Comments under a question (comments part 1). A student reads and writes the comments of a
// question only once it is corrected for them (no spoilers): the question is in one of their
// own sessions, of a year they can still open, and its correction may be shown (practice:
// answered; exam: session finished).

export type CommentFailureReason = "not-found" | "locked" | "not-corrected" | "disabled" | "unverified" | "own-vote" | "invalid-body";
export type CommentFailure = { ok: false; reason: CommentFailureReason; error?: string };

// ------------------------------------------------------------
// Who may use comments (C8: COMMENTS_ACCESS=all opens them to every student)
// ------------------------------------------------------------

function accessConfig() {
  return { mode: process.env.COMMENTS_ACCESS, betaEmails: process.env.COMMENTS_BETA_EMAILS };
}

async function loadCommenter(userId: string) {
  return prisma.user.findUnique({ where: { id: userId }, select: { role: true, email: true, emailVerified: true } });
}

/** Comments are on for this user (one read only in beta mode, cached per request). */
export const commentsEnabledFor = cache(async (userId: string): Promise<boolean> => {
  const config = accessConfig();
  if (config.mode === "all") return true;
  const user = await loadCommenter(userId);
  return user !== null && commentsOpenTo(user, config);
});

/** Comment counts of questions (not deleted comments), for the correction payloads. */
export async function countComments(questionIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (questionIds.length === 0) return counts;
  const rows = await prisma.questionComment.groupBy({
    by: ["questionId"],
    where: { questionId: { in: questionIds }, deletedAt: null },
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
}

async function correctedFor(userId: string, sessionId: string, questionId: string): Promise<Corrected | CommentFailure> {
  const [enabled, owned] = await Promise.all([commentsEnabledFor(userId), loadOwnedSession(userId, sessionId)]);
  if (!enabled) return { ok: false, reason: "disabled" };
  if (!owned) return { ok: false, reason: "not-found" };
  if (owned.locked) return { ok: false, reason: "locked" };
  const sq = await prisma.sessionQuestion.findUnique({
    where: { sessionId_questionId: { sessionId, questionId } },
    select: { answeredAt: true, question: { select: { deletedAt: true } } },
  });
  if (!sq || sq.question.deletedAt) return { ok: false, reason: "not-found" };
  const { session } = owned;
  const revealed = session.completedAt !== null || (session.timing === "PRACTICE" && sq.answeredAt !== null);
  if (!revealed) return { ok: false, reason: "not-corrected" };
  return { ok: true, facultyId: session.facultyYear.facultyId };
}

/** A live comment, and the guard on its question for this student. */
async function commentFor(userId: string, sessionId: string, commentId: string) {
  const comment = await prisma.questionComment.findFirst({
    where: { id: commentId, deletedAt: null },
    select: { id: true, userId: true, questionId: true },
  });
  if (!comment) return { ok: false as const, reason: "not-found" as const };
  const guard = await correctedFor(userId, sessionId, comment.questionId);
  if (!guard.ok) return guard;
  return { ok: true as const, comment, facultyId: guard.facultyId };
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
  user: { select: { id: true, name: true, image: true, role: true } },
} satisfies Prisma.QuestionCommentSelect;

type CommentRow = Prisma.QuestionCommentGetPayload<{ select: typeof COMMENT_SELECT }>;

/** Level shown next to each author: their highest running level in the faculty (students only). */
async function authorLevels(authorIds: string[], facultyId: string, now: Date): Promise<Map<string, string>> {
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

function toView(row: CommentRow, viewerId: string, voted: Set<string>, levels: Map<string, string>): CommentView {
  const staff = row.user.role !== "USER";
  return {
    id: row.id,
    body: row.body,
    upCount: row.upCount,
    votedByMe: voted.has(row.id),
    mine: row.userId === viewerId,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    author: {
      name: displayName(row.user.name),
      initials: nameInitials(row.user.name),
      image: row.user.image,
      avatarClass: avatarColor(row.user.id),
      level: staff ? null : (levels.get(row.userId) ?? null),
    },
  };
}

async function toViews(rows: CommentRow[], viewerId: string, facultyId: string): Promise<CommentView[]> {
  const [votes, levels] = await Promise.all([
    rows.length
      ? prisma.commentVote.findMany({ where: { userId: viewerId, commentId: { in: rows.map((r) => r.id) } }, select: { commentId: true } })
      : [],
    authorLevels([...new Set(rows.map((r) => r.userId))], facultyId, new Date()),
  ]);
  const voted = new Set(votes.map((v) => v.commentId));
  return rows.map((r) => toView(r, viewerId, voted, levels));
}

function pageWhere(questionId: string, sort: CommentSort, cursor: string | null): Prisma.QuestionCommentWhereInput {
  const base: Prisma.QuestionCommentWhereInput = { questionId, deletedAt: null };
  const c = decodeCursor(cursor);
  if (!c) return base;
  const at = new Date(c.at);
  const afterInDate: Prisma.QuestionCommentWhereInput = { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: c.id } }] };
  if (sort === "recent") return { ...base, ...afterInDate };
  return { ...base, OR: [{ upCount: { lt: c.up } }, { upCount: c.up, ...afterInDate }] };
}

function pageOrder(sort: CommentSort): Prisma.QuestionCommentOrderByWithRelationInput[] {
  const byDate: Prisma.QuestionCommentOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];
  return sort === "recent" ? byDate : [{ upCount: "desc" }, ...byDate];
}

/** One page of a question's comments ("Les plus utiles": most votes, then newest; "Récents": newest). */
export async function listComments(userId: string, input: ListCommentsInput): Promise<({ ok: true } & CommentPage) | CommentFailure> {
  const guard = await correctedFor(userId, input.sessionId, input.questionId);
  if (!guard.ok) return guard;
  const [rows, total] = await Promise.all([
    prisma.questionComment.findMany({
      where: pageWhere(input.questionId, input.sort, input.cursor),
      orderBy: pageOrder(input.sort),
      take: COMMENTS_PAGE + 1,
      select: COMMENT_SELECT,
    }),
    prisma.questionComment.count({ where: { questionId: input.questionId, deletedAt: null } }),
  ]);
  const page = rows.slice(0, COMMENTS_PAGE);
  const last = page[page.length - 1];
  const nextCursor =
    rows.length > COMMENTS_PAGE && last ? encodeCursor({ up: last.upCount, at: last.createdAt.toISOString(), id: last.id }) : null;
  return { ok: true, comments: await toViews(page, userId, guard.facultyId), nextCursor, total };
}

// ------------------------------------------------------------
// Writing
// ------------------------------------------------------------

export type CommentOutcome = { ok: true; comment: CommentView } | CommentFailure;

export async function postComment(userId: string, input: { sessionId: string; questionId: string; body: string }): Promise<CommentOutcome> {
  const guard = await correctedFor(userId, input.sessionId, input.questionId);
  if (!guard.ok) return guard;
  const checked = checkCommentBody(input.body);
  if (!checked.ok) return { ok: false, reason: "invalid-body", error: checked.error };
  const user = await loadCommenter(userId);
  if (!user?.emailVerified) return { ok: false, reason: "unverified" };
  const row = await prisma.questionComment.create({
    data: { questionId: input.questionId, userId, body: checked.body },
    select: COMMENT_SELECT,
  });
  const [view] = await toViews([row], userId, guard.facultyId);
  return { ok: true, comment: view! };
}

/** Own comment, any time (owner decision). Votes received stay. */
export async function editComment(userId: string, input: { sessionId: string; commentId: string; body: string }): Promise<CommentOutcome> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  if (found.comment.userId !== userId) return { ok: false, reason: "not-found" };
  const checked = checkCommentBody(input.body);
  if (!checked.ok) return { ok: false, reason: "invalid-body", error: checked.error };
  const updated = await prisma.questionComment.updateManyAndReturn({
    where: { id: input.commentId, userId, deletedAt: null },
    data: { body: checked.body, editedAt: new Date() },
    select: COMMENT_SELECT,
  });
  if (updated.length === 0) return { ok: false, reason: "not-found" };
  const [view] = await toViews(updated, userId, found.facultyId);
  return { ok: true, comment: view! };
}

/** Own comment, any time (soft delete). */
export async function deleteComment(userId: string, input: { sessionId: string; commentId: string }): Promise<{ ok: true } | CommentFailure> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  if (found.comment.userId !== userId) return { ok: false, reason: "not-found" };
  const deleted = await prisma.questionComment.updateMany({
    where: { id: input.commentId, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return deleted.count === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

export type VoteOutcome = { ok: true; upCount: number; voted: boolean } | CommentFailure;

/**
 * "▲ Utile" on / off. The vote row and the counter change in one transaction, and only when the
 * row really changed, so a double tap counts once and upCount always equals the vote rows.
 */
export async function voteComment(userId: string, input: { sessionId: string; commentId: string; voted: boolean }): Promise<VoteOutcome> {
  const found = await commentFor(userId, input.sessionId, input.commentId);
  if (!found.ok) return found;
  if (found.comment.userId === userId) return { ok: false, reason: "own-vote" };
  const { commentId } = input;
  const upCount = await prisma.$transaction(async (tx) => {
    if (input.voted) {
      const added = await tx.commentVote.createMany({ data: [{ userId, commentId }], skipDuplicates: true });
      if (added.count === 1) await tx.questionComment.update({ where: { id: commentId }, data: { upCount: { increment: 1 } } });
    } else {
      const removed = await tx.commentVote.deleteMany({ where: { userId, commentId } });
      if (removed.count === 1) await tx.questionComment.update({ where: { id: commentId }, data: { upCount: { decrement: 1 } } });
    }
    const row = await tx.questionComment.findUniqueOrThrow({ where: { id: commentId }, select: { upCount: true } });
    return row.upCount;
  });
  return { ok: true, upCount, voted: input.voted };
}
