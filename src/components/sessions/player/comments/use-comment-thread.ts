"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";

import { deleteCommentByStaffAction, hideCommentAction } from "@/actions/admin/comments";
import { deleteCommentAction, editCommentAction, listCommentsAction, postCommentAction, reportCommentAction, voteCommentAction } from "@/actions/comments";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import type { CommentReportReason } from "@/lib/comments/moderation";
import { mergePages, type CommentSort } from "@/lib/comments/rules";
import type { CommentView } from "@/types/comments";

interface ThreadState {
  comments: CommentView[];
  nextCursor: string | null;
  total: number;
  /** Staff who may hide / delete this question's comments from here. */
  canModerate: boolean;
  /** ISO: posting refused until then. */
  bannedUntil: string | null;
  /** Time of the last load, for relative dates and the "Nouveau" tag. */
  now: number;
  status: "loading" | "ready" | "error";
  error: string | null;
}

const LOADING: ThreadState = { comments: [], nextCursor: null, total: 0, canModerate: false, bannedUntil: null, now: 0, status: "loading", error: null };

/** Comments of one question: pages, sort, post, edit, delete and votes (optimistic). */
export function useCommentThread(sessionId: string, questionId: string, onCount: Dispatch<SetStateAction<number>>) {
  const faculty = useFaculty();
  const [sort, setSort] = useState<CommentSort>("top");
  const [state, setState] = useState<ThreadState>(LOADING);
  const [loadingMore, setLoadingMore] = useState(false);
  const [posting, setPosting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void listCommentsAction({ sessionId, questionId, sort, cursor: null }).then((result) => {
      if (cancelled) return;
      if (!result.success) return setState({ ...LOADING, status: "error", error: result.error });
      setState({ ...result.data, now: Date.now(), status: "ready", error: null });
      onCount(result.data.total);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId, questionId, sort, reloadKey, onCount]);

  const changeSort = (next: CommentSort) => {
    if (next === sort) return;
    setState(LOADING);
    setSort(next);
  };
  const retry = () => {
    setState(LOADING);
    setReloadKey((k) => k + 1);
  };

  const loadMore = async () => {
    if (!state.nextCursor || loadingMore) return;
    setLoadingMore(true);
    const result = await listCommentsAction({ sessionId, questionId, sort, cursor: state.nextCursor });
    setLoadingMore(false);
    if (!result.success) return void toast.error(result.error);
    setState((s) => ({ ...s, comments: mergePages(s.comments, result.data.comments), nextCursor: result.data.nextCursor, total: result.data.total }));
  };

  const setComment = useCallback((id: string, change: (c: CommentView) => CommentView) => {
    setState((s) => ({ ...s, comments: s.comments.map((c) => (c.id === id ? change(c) : c)) }));
  }, []);

  const post = async (body: string): Promise<boolean> => {
    setPosting(true);
    const result = await postCommentAction({ sessionId, questionId, body });
    setPosting(false);
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    setState((s) => ({ ...s, comments: [result.data, ...s.comments], total: s.total + 1, now: Date.now() }));
    onCount((n) => n + 1);
    toast.success("Commentaire publié");
    return true;
  };

  const edit = async (id: string, body: string): Promise<boolean> => {
    const result = await editCommentAction({ sessionId, commentId: id, body });
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    setComment(id, () => result.data);
    toast.success("Commentaire modifié");
    return true;
  };

  /** Out of the list; the public count only moves for a comment everyone could see. */
  const dropComment = (id: string) => {
    const visible = state.comments.find((c) => c.id === id)?.status === "visible";
    setState((s) => ({ ...s, comments: s.comments.filter((c) => c.id !== id), total: visible ? Math.max(0, s.total - 1) : s.total }));
    if (visible) onCount((n) => Math.max(0, n - 1));
  };

  const remove = async (id: string) => {
    const result = await deleteCommentAction({ sessionId, commentId: id });
    if (!result.success) return void toast.error(result.error);
    dropComment(id);
    toast.success("Commentaire supprimé");
  };

  /** "Signaler": the comment stays in the list ("Déjà signalé"), unless the alert hid it. */
  const report = async (id: string, reason: CommentReportReason, message: string | null): Promise<boolean> => {
    const result = await reportCommentAction({ sessionId, commentId: id, reason, message });
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    if (result.data.hidden) dropComment(id);
    else setComment(id, (c) => ({ ...c, reportedByMe: true }));
    toast.success(result.data.already ? "Tu avais déjà signalé ce commentaire." : "Merci, l'équipe va vérifier.");
    return true;
  };

  /** Staff in the player: Masquer / Supprimer without opening the inbox. */
  const moderate = async (id: string, kind: "hide" | "delete", reason: CommentReportReason): Promise<boolean> => {
    const run = kind === "hide" ? hideCommentAction : deleteCommentByStaffAction;
    const result = await run({ faculty: faculty.slug, commentId: id, reason });
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    dropComment(id);
    toast.success(kind === "hide" ? "Commentaire masqué." : "Commentaire supprimé.");
    return true;
  };

  const vote = async (comment: CommentView) => {
    const voted = !comment.votedByMe;
    setComment(comment.id, (c) => ({ ...c, votedByMe: voted, upCount: c.upCount + (voted ? 1 : -1) }));
    const result = await voteCommentAction({ sessionId, commentId: comment.id, voted });
    if (!result.success) {
      setComment(comment.id, (c) => ({ ...c, votedByMe: !voted, upCount: c.upCount + (voted ? -1 : 1) }));
      return void toast.error(result.error);
    }
    setComment(comment.id, (c) => ({ ...c, votedByMe: result.data.voted, upCount: result.data.upCount }));
  };

  return { sort, changeSort, state, retry, loadMore, loadingMore, posting, post, edit, remove, vote, report, moderate };
}
