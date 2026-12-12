import { z } from "zod";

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
});

export const postCommentSchema = z.object({ sessionId: id, questionId: id, body });
export const editCommentSchema = z.object({ sessionId: id, commentId: id, body });
export const deleteCommentSchema = z.object({ sessionId: id, commentId: id });
export const voteCommentSchema = z.object({ sessionId: id, commentId: id, voted: z.boolean() });
