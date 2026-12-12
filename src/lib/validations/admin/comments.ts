import { z } from "zod";

import { BAN_DURATIONS, COMMENT_REPORT_REASONS } from "@/lib/comments/moderation";

const id = z.string().trim().min(1).max(40);
const reason = z.enum(COMMENT_REPORT_REASONS, { error: "Choisis une raison." });

export const commentDetailSchema = z.object({ commentId: id });
export const keepCommentSchema = z.object({ commentId: id });
export const pinCommentSchema = z.object({ commentId: id, pinned: z.boolean() });
export const removeCommentSchema = z.object({ commentId: id, reason });
/** `null` lifts the ban. */
export const banCommenterSchema = z.object({ commentId: id, duration: z.enum(BAN_DURATIONS).nullable() });
