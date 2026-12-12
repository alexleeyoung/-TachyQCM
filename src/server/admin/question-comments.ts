import "server-only";

import { prisma } from "@/lib/prisma";
import type { StaffCommentsSummary } from "@/types/comments";

// Comments part 5: what the content team sees of a question's comments (editor panel and
// reports inbox detail). Callers have already checked the question is in their faculty.

/** Comments shown in the panel. */
export const STAFF_TOP_COMMENTS = 5;

const PUBLIC = { deletedAt: null, hiddenAt: null } as const;

/** Public comment count and the top 5 top-level comments by ▲ (pinned first). */
export async function getStaffComments(questionId: string): Promise<StaffCommentsSummary> {
  const [total, top] = await Promise.all([
    prisma.questionComment.count({ where: { questionId, ...PUBLIC } }),
    prisma.questionComment.findMany({
      where: { questionId, parentId: null, ...PUBLIC },
      orderBy: [{ pinnedAt: { sort: "desc", nulls: "last" } }, { upCount: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      take: STAFF_TOP_COMMENTS,
      select: {
        id: true,
        body: true,
        upCount: true,
        replyCount: true,
        createdAt: true,
        pinnedAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ]);

  return {
    total,
    top: top.map((c) => ({
      id: c.id,
      body: c.body,
      upCount: c.upCount,
      replyCount: c.replyCount,
      createdAt: c.createdAt.toISOString(),
      authorName: c.user.name ?? c.user.email,
      pinned: c.pinnedAt !== null,
    })),
  };
}
