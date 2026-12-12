"use client";

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";

import { pinCommentAction } from "@/actions/admin/comments";
import { listCommentsAction, postCommentAction } from "@/actions/comments";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useCommentMutations, type CommentListTarget } from "@/components/sessions/player/comments/use-comment-mutations";
import { mergePages, type CommentSort } from "@/lib/comments/rules";
import type { CommentView } from "@/types/comments";

interface ThreadState {
  comments: CommentView[];
  nextCursor: string | null;
  /** Comments and replies everyone sees. */
  total: number;
  /** Staff who may hide / delete / pin this question's comments from here. */
  canModerate: boolean;
  /** ISO: posting refused until then. */
  bannedUntil: string | null;
  /** Discussion page: the thread put first and the reply to highlight. */
  focus: { rootId: string; replyId: string | null } | null;
  /** Time of the last load, for relative dates and the "Nouveau" tag. */
  now: number;
  status: "loading" | "ready" | "error";
  error: string | null;
}

const LOADING: ThreadState = {
  comments: [],
  nextCursor: null,
  total: 0,
  canModerate: false,
  bannedUntil: null,
  focus: null,
  now: 0,
  status: "loading",
  error: null,
};

/**
 * Comments of one question: pages, sort, post, edit, delete, votes (optimistic) and the pin.
 * `focusId` (discussion page): that comment's thread comes first.
 */
export function useCommentThread(sessionId: string, questionId: string, onCount: Dispatch<SetStateAction<number>>, focusId: string | null = null) {
  const faculty = useFaculty();
  const [sort, setSort] = useState<CommentSort>("top");
  const [state, setState] = useState<ThreadState>(LOADING);
  const [loadingMore, setLoadingMore] = useState(false);
  const [posting, setPosting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void listCommentsAction({ sessionId, questionId, sort, cursor: null, focusId }).then((result) => {
      if (cancelled) return;
      if (!result.success) return setState({ ...LOADING, status: "error", error: result.error });
      setState({ ...result.data, now: Date.now(), status: "ready", error: null });
      onCount(result.data.total);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId, questionId, sort, reloadKey, onCount, focusId]);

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
    const result = await listCommentsAction({ sessionId, questionId, sort, cursor: state.nextCursor, focusId });
    setLoadingMore(false);
    if (!result.success) return void toast.error(result.error);
    setState((s) => ({ ...s, comments: mergePages(s.comments, result.data.comments), nextCursor: result.data.nextCursor, total: result.data.total }));
  };

  /** The public count of the question (header and the section's button) moves by `delta`. */
  const bumpTotal = useCallback(
    (delta: number) => {
      setState((s) => ({ ...s, total: Math.max(0, s.total + delta) }));
      onCount((n) => Math.max(0, n + delta));
    },
    [onCount],
  );

  const target = useMemo<CommentListTarget>(
    () => ({
      update: (id, change) => setState((s) => ({ ...s, comments: s.comments.map((c) => (c.id === id ? change(c) : c)) })),
      drop: (id) => setState((s) => ({ ...s, comments: s.comments.filter((c) => c.id !== id) })),
      onPublicCount: bumpTotal,
    }),
    [bumpTotal],
  );
  const mutations = useCommentMutations(sessionId, target);

  const post = async (body: string): Promise<boolean> => {
    setPosting(true);
    const result = await postCommentAction({ sessionId, questionId, body });
    setPosting(false);
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    // Under the pinned comment, which always stays first
    setState((s) => {
      const pinned = s.comments.filter((c) => c.pinned);
      const rest = s.comments.filter((c) => !c.pinned);
      return { ...s, comments: [...pinned, result.data, ...rest], now: Date.now() };
    });
    bumpTotal(1);
    toast.success("Commentaire publié");
    return true;
  };

  /** Épingler / Désépingler (staff, R3): one pinned comment, moved first; unpinning leaves it in place. */
  const pin = async (comment: CommentView) => {
    const pinned = !comment.pinned;
    const result = await pinCommentAction({ faculty: faculty.slug, commentId: comment.id, pinned });
    if (!result.success) return void toast.error(result.error);
    setState((s) => {
      const comments = s.comments.map((c) => ({ ...c, pinned: pinned ? c.id === comment.id : c.id === comment.id ? false : c.pinned }));
      if (!pinned) return { ...s, comments };
      const first = comments.find((c) => c.id === comment.id)!;
      return { ...s, comments: [first, ...comments.filter((c) => c.id !== comment.id)] };
    });
    toast.success(pinned ? "Commentaire épinglé" : "Commentaire désépinglé");
  };

  return { sort, changeSort, state, retry, loadMore, loadingMore, posting, post, pin, bumpTotal, target, ...mutations };
}
