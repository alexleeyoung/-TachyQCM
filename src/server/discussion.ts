import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { excerpt } from "@/lib/admin/exams";
import { commentStatus } from "@/lib/comments/moderation";
import { facultyPath } from "@/lib/faculty/paths";
import { discussionPath } from "@/lib/notifications/rules";
import { prisma } from "@/lib/prisma";
import { examLabel } from "@/lib/sessions/exams";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { commentsEnabledFor, receivedUps } from "@/server/comments";
import { loadOwnedSession, loadSessionQuestion } from "@/server/player";
import type { DiscussionOutcome, MyCommentsData, MyCommentView } from "@/types/discussion";

// Read-only discussion page and "Mes commentaires" (comments part 4). Same no-spoiler rule as
// the player: the page opens only when the student was already corrected on the question in one
// of their own sessions of an open year of this faculty (practice: answered; exam: finished).

/** Sessions where the question may be corrected for this student (also the favorites page). */
export function correctedWhere(userId: string, questionId: string, yearIds: string[]): Prisma.SessionQuestionWhereInput {
  return {
    questionId,
    question: { deletedAt: null },
    session: { userId, facultyYearId: { in: yearIds } },
    OR: [{ session: { completedAt: { not: null } } }, { answeredAt: { not: null }, session: { timing: "PRACTICE" } }],
  };
}

export async function getDiscussion(userId: string, facultyId: string, questionId: string): Promise<DiscussionOutcome> {
  const [enabled, yearIds, question] = await Promise.all([
    commentsEnabledFor(userId),
    getAccessibleFacultyYearIds(userId, facultyId),
    prisma.question.findFirst({
      where: { id: questionId, deletedAt: null, status: "PUBLISHED", exam: { module: { facultyYear: { facultyId } } } },
      select: { id: true },
    }),
  ]);
  if (!enabled) return { status: "disabled" };
  if (!question) return { status: "not-found" };
  const found = await prisma.sessionQuestion.findFirst({
    where: correctedWhere(userId, questionId, yearIds),
    orderBy: { session: { updatedAt: "desc" } },
    select: { sessionId: true, position: true },
  });
  if (!found) return { status: "not-corrected" };
  const owned = await loadOwnedSession(userId, found.sessionId);
  if (!owned || owned.locked) return { status: "not-corrected" };
  const loaded = await loadSessionQuestion(userId, owned.session, found.position);
  // Never a question without its correction here (checked above; a guard if the rules ever differ)
  if (!loaded?.question.correction) return { status: "not-corrected" };
  const { session } = owned;
  return {
    status: "ok",
    data: {
      sessionId: session.id,
      question: loaded.question,
      total: loaded.total,
      caseInfo: loaded.caseInfo,
      sessionHref: facultyPath(session.facultyYear.faculty.slug, `/sessions/${session.id}?q=${found.position}`),
      sessionName: session.name,
    },
  };
}

/** Comments shown on "Mes commentaires" (newest first). */
export const MY_COMMENTS_SHOWN = 50;

/**
 * Own comments and replies in this faculty, newest first, except the ones their author deleted
 * (the team's removals stay, so the student reads them), with the ▲ received.
 */
export async function listMyComments(userId: string, facultySlug: string, facultyId: string): Promise<MyCommentsData> {
  const where: Prisma.QuestionCommentWhereInput = {
    userId,
    question: { deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    OR: [{ deletedAt: null }, { hiddenById: { not: null } }],
  };
  const [rows, total, ups] = await Promise.all([
    prisma.questionComment.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MY_COMMENTS_SHOWN + 1,
      select: {
        id: true,
        body: true,
        parentId: true,
        upCount: true,
        replyCount: true,
        pinnedAt: true,
        hiddenAt: true,
        hiddenById: true,
        deletedAt: true,
        createdAt: true,
        questionId: true,
        question: {
          select: { statement: true, exam: { select: { examYear: true, period: true, kind: true, module: { select: { name: true } } } } },
        },
      },
    }),
    prisma.questionComment.count({ where }),
    receivedUps([userId], facultyId),
  ]);
  const comments = rows.slice(0, MY_COMMENTS_SHOWN).map((r): MyCommentView => {
    const status = commentStatus(r);
    return {
      id: r.id,
      body: r.body,
      isReply: r.parentId !== null,
      upCount: r.upCount,
      replyCount: r.replyCount,
      status: status === "visible" ? "visible" : status === "pending" ? "pending" : "removed",
      pinned: r.pinnedAt !== null && status === "visible",
      createdAt: r.createdAt.toISOString(),
      questionExcerpt: excerpt(r.question.statement, 140),
      examLabel: examLabel({ ...r.question.exam, moduleName: r.question.exam.module.name }),
      href: discussionPath(facultySlug, r.questionId, r.id),
    };
  });
  return { comments, more: rows.length > MY_COMMENTS_SHOWN, total, ups: ups.get(userId) ?? 0 };
}
