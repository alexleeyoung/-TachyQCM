"use server";

import type { z } from "zod";

import {
  deleteCommentSchema,
  editCommentSchema,
  listCommentsSchema,
  listRepliesSchema,
  postCommentSchema,
  postReplySchema,
  reportCommentSchema,
  voteCommentSchema,
} from "@/lib/validations/comments";
import { assertActiveSession, requireUser } from "@/server/auth";
import {
  deleteComment,
  editComment,
  listComments,
  listReplies,
  postComment,
  postReply,
  reportComment,
  voteComment,
  type CommentFailureReason,
} from "@/server/comments";
import { rateLimit, type RateLimitBucket } from "@/server/rate-limit";
import type { CommentPage, CommentView, ReplyPage } from "@/types/comments";

export type CommentResult<T> = { success: true; data: T } | { success: false; error: string };

const MESSAGES: Record<Exclude<CommentFailureReason, "invalid-body">, string> = {
  "not-found": "Ce commentaire n'existe plus. Recharge les commentaires.",
  locked: "Ton accès à cette année a expiré. Renouvelle-le pour continuer.",
  "not-corrected": "Les commentaires s'affichent une fois la question corrigée.",
  disabled: "Les commentaires ne sont pas encore ouverts pour ton compte.",
  unverified: "Confirme ton adresse e-mail pour pouvoir commenter.",
  "own-vote": "Tu ne peux pas voter pour ton commentaire.",
  banned: "Tu ne peux plus commenter pour le moment.",
  "own-report": "Tu ne peux pas signaler ton propre commentaire.",
  removed: "Ce commentaire a été retiré par l'équipe : il ne peut plus être modifié.",
  "parent-gone": "Ce commentaire n'est plus visible : tu ne peux plus y répondre.",
};
const RATE_LIMITED = "Trop d'actions d'un coup. Réessaie dans quelques minutes.";
const ERROR = "Une erreur est survenue. Réessaie.";

type ServiceFailure = { ok: false; reason: CommentFailureReason; error?: string };

/** Auth, Zod, rate limit, one device at a time (writes) and errors, shared by every comment action. */
async function run<S extends z.ZodType, O extends { ok: true } | ServiceFailure, D>(
  schema: S,
  input: unknown,
  bucket: RateLimitBucket,
  service: (userId: string, data: z.infer<S>) => Promise<O>,
  pick: (outcome: Extract<O, { ok: true }>) => D,
  writes = true,
): Promise<CommentResult<D>> {
  const user = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  const [allowed] = await Promise.all([rateLimit(bucket, `user:${user.id}`), writes ? assertActiveSession(user) : null]);
  if (!allowed) return { success: false, error: RATE_LIMITED };
  try {
    const outcome = await service(user.id, parsed.data);
    if (!outcome.ok) {
      const failure = outcome as ServiceFailure;
      // The service's own text first (body rules, ban end date)
      if (failure.error) return { success: false, error: failure.error };
      if (failure.reason === "invalid-body") return { success: false, error: ERROR };
      return { success: false, error: MESSAGES[failure.reason] ?? ERROR };
    }
    return { success: true, data: pick(outcome as Extract<O, { ok: true }>) };
  } catch (error) {
    console.error(`[comments:${bucket}] failed`, error);
    return { success: false, error: ERROR };
  }
}

export async function listCommentsAction(input: unknown): Promise<CommentResult<CommentPage>> {
  return run(
    listCommentsSchema,
    input,
    "player",
    listComments,
    (o) => ({ comments: o.comments, nextCursor: o.nextCursor, total: o.total, canModerate: o.canModerate, bannedUntil: o.bannedUntil, focus: o.focus }),
    false,
  );
}

/** "Signaler" (comments part 2): 20 alerts per day per student. */
export async function reportCommentAction(input: unknown): Promise<CommentResult<{ already: boolean; hidden: boolean }>> {
  return run(reportCommentSchema, input, "comment-report", reportComment, (o) => ({ already: o.already, hidden: o.hidden }));
}

export async function postCommentAction(input: unknown): Promise<CommentResult<CommentView>> {
  return run(postCommentSchema, input, "comment", postComment, (o) => o.comment);
}

export async function editCommentAction(input: unknown): Promise<CommentResult<CommentView>> {
  return run(editCommentSchema, input, "player", editComment, (o) => o.comment);
}

/** Replies (comments part 3): same bucket and rules as a comment. */
export async function postReplyAction(input: unknown): Promise<CommentResult<CommentView>> {
  return run(postReplySchema, input, "comment", postReply, (o) => o.comment);
}

export async function listRepliesAction(input: unknown): Promise<CommentResult<ReplyPage>> {
  return run(listRepliesSchema, input, "player", listReplies, (o) => ({ replies: o.replies, nextCursor: o.nextCursor }), false);
}

/** `placeholder`: a comment with replies stays as "Commentaire supprimé". */
export async function deleteCommentAction(input: unknown): Promise<CommentResult<{ placeholder: boolean }>> {
  return run(deleteCommentSchema, input, "player", deleteComment, (o) => ({ placeholder: o.placeholder }));
}

export async function voteCommentAction(input: unknown): Promise<CommentResult<{ upCount: number; voted: boolean }>> {
  return run(voteCommentSchema, input, "comment-vote", voteComment, (o) => ({ upCount: o.upCount, voted: o.voted }));
}
