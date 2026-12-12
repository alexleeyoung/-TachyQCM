import { z } from "zod";

import { COMMENT_REPORT_REASONS, REPORT_MESSAGE_MAX } from "@/lib/comments/moderation";

// The content rules (length, links, phones, codes) run in the service through checkCommentBody,
// so the form and the server give the same message. Zod only bounds the raw input.
const RAW_BODY_MAX = 4000;

const id = z.string().trim().min(1).max(40);
const body = z.string().max(RAW_BODY_MAX, { error: "Ton commentaire est trop long." });

export const listCommentsSchema = z.object({
  sessionId: id,
  questionId: id,
  sort: z.enum(["top", "recent"]),
  cursor: z.string().max(120).nullable(),
  /** Discussion page (part 4): this comment (or its thread) comes first on the first page. */
  focusId: id.nullable().optional(),
});

export const postCommentSchema = z.object({ sessionId: id, questionId: id, body });
/** parentId may be a reply: the service attaches to its parent (one level). */
export const postReplySchema = z.object({ sessionId: id, parentId: id, body });
export const listRepliesSchema = z.object({ sessionId: id, parentId: id, cursor: z.string().max(120).nullable() });
export const editCommentSchema = z.object({ sessionId: id, commentId: id, body });
export const deleteCommentSchema = z.object({ sessionId: id, commentId: id });
export const voteCommentSchema = z.object({ sessionId: id, commentId: id, voted: z.boolean() });

export const reportCommentSchema = z.object({
  sessionId: id,
  commentId: id,
  reason: z.enum(COMMENT_REPORT_REASONS, { error: "Choisis un motif." }),
  message: z
    .string()
    .trim()
    .max(REPORT_MESSAGE_MAX, { error: `Ton message fait au plus ${REPORT_MESSAGE_MAX} caractères.` })
    .nullable()
    .transform((m) => m || null),
});
