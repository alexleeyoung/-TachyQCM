"use client";

import { toast } from "sonner";

import { deleteCommentByStaffAction, hideCommentAction } from "@/actions/admin/comments";
import { deleteCommentAction, editCommentAction, reportCommentAction, voteCommentAction } from "@/actions/comments";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import type { CommentReportReason } from "@/lib/comments/moderation";
import type { CommentView } from "@/types/comments";

export interface CommentListTarget {
  /** Changes one item of the list. */
  update: (id: string, change: (c: CommentView) => CommentView) => void;
  /** Takes an item out of the list. */
  drop: (id: string) => void;
  /** A comment everyone could see is gone (or back): the public count moves by `delta`. */
  onPublicCount: (delta: number) => void;
}

/** "Commentaire supprimé": a top-level comment gone with replies keeps its place, without text or author. */
export function toPlaceholder(c: CommentView): CommentView {
  return {
    ...c,
    body: "",
    status: "deleted",
    mine: false,
    upCount: 0,
    votedByMe: false,
    pinned: false,
    editedAt: null,
    removedReason: null,
    beforeCorrection: null,
    badges: { team: false, questionAuthor: false },
    author: { handle: null, name: "", initials: "", avatarUrl: null, avatarClass: "", level: null, visitor: null },
  };
}

/** Gone for everyone: a top-level comment with replies becomes the placeholder, anything else leaves the list. */
function removeFrom(target: CommentListTarget, c: CommentView, placeholder: boolean) {
  if (placeholder) target.update(c.id, toPlaceholder);
  else target.drop(c.id);
  if (c.status === "visible") target.onPublicCount(-1);
}

/** Edit, delete, report, staff moderation and votes on the comments (or replies) of one list. */
export function useCommentMutations(sessionId: string, target: CommentListTarget) {
  const faculty = useFaculty();

  const edit = async (c: CommentView, body: string): Promise<boolean> => {
    const result = await editCommentAction({ sessionId, commentId: c.id, body });
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    target.update(c.id, () => result.data);
    toast.success(c.parentId ? "Réponse modifiée" : "Commentaire modifié");
    return true;
  };

  const remove = async (c: CommentView) => {
    const result = await deleteCommentAction({ sessionId, commentId: c.id });
    if (!result.success) return void toast.error(result.error);
    removeFrom(target, c, result.data.placeholder);
    toast.success(c.parentId ? "Réponse supprimée" : "Commentaire supprimé");
  };

  /** "Signaler": the comment stays in the list ("Déjà signalé"), unless the alert hid it. */
  const report = async (c: CommentView, reason: CommentReportReason, message: string | null): Promise<boolean> => {
    const result = await reportCommentAction({ sessionId, commentId: c.id, reason, message });
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    if (result.data.hidden) removeFrom(target, c, c.parentId === null && c.replyCount > 0);
    else target.update(c.id, (x) => ({ ...x, reportedByMe: true }));
    toast.success(result.data.already ? "Tu avais déjà signalé ce commentaire." : "Merci, l'équipe va vérifier.");
    return true;
  };

  /** Staff in the player: Masquer / Supprimer without opening the inbox. */
  const moderate = async (c: CommentView, kind: "hide" | "delete", reason: CommentReportReason): Promise<boolean> => {
    const run = kind === "hide" ? hideCommentAction : deleteCommentByStaffAction;
    const result = await run({ faculty: faculty.slug, commentId: c.id, reason });
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    removeFrom(target, c, c.parentId === null && c.replyCount > 0);
    toast.success(kind === "hide" ? "Commentaire masqué." : "Commentaire supprimé.");
    return true;
  };

  /** "▲ Utile", optimistic. */
  const vote = async (c: CommentView) => {
    const voted = !c.votedByMe;
    target.update(c.id, (x) => ({ ...x, votedByMe: voted, upCount: x.upCount + (voted ? 1 : -1) }));
    const result = await voteCommentAction({ sessionId, commentId: c.id, voted });
    if (!result.success) {
      target.update(c.id, (x) => ({ ...x, votedByMe: !voted, upCount: x.upCount + (voted ? -1 : 1) }));
      return void toast.error(result.error);
    }
    target.update(c.id, (x) => ({ ...x, votedByMe: result.data.voted, upCount: result.data.upCount }));
  };

  return { edit, remove, report, moderate, vote };
}

export type CommentMutations = ReturnType<typeof useCommentMutations>;
