"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { listRepliesAction, postReplyAction } from "@/actions/comments";
import { CommentComposer } from "@/components/sessions/player/comments/CommentComposer";
import { CommentItem } from "@/components/sessions/player/comments/CommentItem";
import { useCommentMutations, type CommentListTarget } from "@/components/sessions/player/comments/use-comment-mutations";
import type { useCommentThread } from "@/components/sessions/player/comments/use-comment-thread";
import { Button } from "@/components/ui/button";
import { mergePages } from "@/lib/comments/rules";
import { mentionOf, repliesLabel } from "@/lib/comments/thread";
import { cn } from "@/lib/utils";
import type { CommentView } from "@/types/comments";

interface CommentThreadProps {
  sessionId: string;
  comment: CommentView;
  now: number;
  canModerate: boolean;
  /** Banned students read and vote but can't reply. */
  banned: boolean;
  thread: ReturnType<typeof useCommentThread>;
  /** Discussion page (part 4): opened from a notification, replies loaded, highlighted. */
  focus?: { replyId: string | null } | null;
}

interface Composer {
  /** Remounts the field when replying to someone else. */
  key: number;
  prefill: string;
}

/**
 * A top-level comment and its replies (one level): "Voir les N réponses" (oldest first, 5 at a
 * time, then "Voir plus"), "Répondre" under the comment and under each reply. Replying to a reply
 * opens the same field, started with "@Amine B.".
 */
export function CommentThread({ sessionId, comment: c, now, canModerate, banned, thread: t, focus = null }: CommentThreadProps) {
  const [replies, setReplies] = useState<CommentView[]>([]);
  const [fetched, setFetched] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [composer, setComposer] = useState<Composer | null>(null);
  const [posting, setPosting] = useState(false);

  const { bumpTotal, target: parentTarget } = t;
  const target = useMemo<CommentListTarget>(
    () => ({
      update: (id, change) => setReplies((list) => list.map((r) => (r.id === id ? change(r) : r))),
      drop: (id) => setReplies((list) => list.filter((r) => r.id !== id)),
      onPublicCount: (delta) => {
        bumpTotal(delta);
        parentTarget.update(c.id, (p) => ({ ...p, replyCount: Math.max(0, p.replyCount + delta) }));
      },
    }),
    [bumpTotal, parentTarget, c.id],
  );
  const m = useCommentMutations(sessionId, target);

  const canReply = !banned && c.status === "visible";
  const openComposer = (prefill: string) => setComposer((old) => ({ key: (old?.key ?? 0) + 1, prefill }));

  const load = async () => {
    if (loading) return;
    setLoading(true);
    const result = await listRepliesAction({ sessionId, parentId: c.id, cursor: fetched ? nextCursor : null });
    setLoading(false);
    if (!result.success) return void toast.error(result.error);
    // Own replies posted before the first load stay after the server's page
    setReplies((list) => (fetched ? mergePages(list, result.data.replies) : mergePages(result.data.replies, list)));
    setNextCursor(result.data.nextCursor);
    setFetched(true);
  };

  const post = async (body: string): Promise<boolean> => {
    setPosting(true);
    const result = await postReplyAction({ sessionId, parentId: c.id, body });
    setPosting(false);
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    setReplies((list) => [...list, result.data]);
    target.onPublicCount(1);
    setComposer(null);
    toast.success("Réponse publiée");
    return true;
  };

  // Focused thread: its first replies load at once, then the screen moves to the comment (or the reply)
  const root = useRef<HTMLDivElement>(null);
  const focusReplyId = focus?.replyId ?? null;
  const focused = focus !== null;
  const replyCount = c.replyCount;
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    const reveal = () => {
      const target = (focusReplyId && document.getElementById(`comment-${focusReplyId}`)) || root.current;
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    if (replyCount === 0) {
      reveal();
      return;
    }
    void listRepliesAction({ sessionId, parentId: c.id, cursor: null }).then((result) => {
      if (cancelled) return;
      if (result.success) {
        setReplies(result.data.replies);
        setNextCursor(result.data.nextCursor);
        setFetched(true);
      }
      requestAnimationFrame(reveal);
    });
    return () => {
      cancelled = true;
    };
  }, [focused, focusReplyId, replyCount, sessionId, c.id]);

  const shown = replies.filter((r) => r.status === "visible").length;
  const more = fetched ? nextCursor !== null : c.replyCount > shown;
  const highlight = "rounded-xl bg-primary/5 ring-2 ring-primary/30 ring-offset-2 ring-offset-background";

  return (
    <div ref={root} id={`comment-${c.id}`} className={cn("scroll-mt-24", focused && !focusReplyId && highlight)}>
    <CommentItem
      comment={c}
      now={now}
      canModerate={canModerate}
      onVote={() => void t.vote(c)}
      onEdit={(body) => t.edit(c, body)}
      onDelete={() => t.remove(c)}
      onReport={(reason, message) => t.report(c, reason, message)}
      onModerate={(kind, reason) => t.moderate(c, kind, reason)}
      onReply={canReply ? () => openComposer("") : undefined}
      onPin={canModerate ? () => void t.pin(c) : undefined}
    >
      {(replies.length > 0 || more || composer) && (
        <div className="grid border-l-2 border-muted pl-3">
          {replies.length > 0 && (
            <ul aria-label="Réponses">
              {replies.map((r) => (
                <li key={r.id} id={`comment-${r.id}`} className={cn("scroll-mt-24", r.id === focusReplyId && highlight)}>
                  <CommentItem
                    comment={r}
                    now={now}
                    canModerate={canModerate}
                    compact
                    onVote={() => void m.vote(r)}
                    onEdit={(body) => m.edit(r, body)}
                    onDelete={() => m.remove(r)}
                    onReport={(reason, message) => m.report(r, reason, message)}
                    onModerate={(kind, reason) => m.moderate(r, kind, reason)}
                    onReply={canReply ? () => openComposer(r.mine ? "" : mentionOf(r.author.name)) : undefined}
                  />
                </li>
              ))}
            </ul>
          )}
          {more && (
            <Button variant="ghost" size="sm" className="h-8 justify-self-start px-2 text-primary" loading={loading} onClick={() => void load()}>
              {fetched ? "Voir plus de réponses" : repliesLabel(c.replyCount, shown)}
            </Button>
          )}
          {composer && canReply && (
            <div className="py-2">
              <CommentComposer
                key={composer.key}
                prefill={composer.prefill}
                submitLabel="Répondre"
                pending={posting}
                autoFocus
                compact
                placeholder="Écris ta réponse…"
                ariaLabel={`Répondre à ${c.author.name}`}
                onCancel={() => setComposer(null)}
                onSubmit={post}
              />
            </div>
          )}
        </div>
      )}
    </CommentItem>
    </div>
  );
}
