"use client";

import { Ban, MessageCircle } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { CommentComposer } from "@/components/sessions/player/comments/CommentComposer";
import { CommentThread } from "@/components/sessions/player/comments/CommentThread";
import { CommentsSkeleton } from "@/components/sessions/player/comments/CommentsSkeleton";
import { useCommentThread } from "@/components/sessions/player/comments/use-comment-thread";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { banText } from "@/lib/comments/moderation";
import { COMMENT_SORTS, SORT_LABELS, type CommentSort } from "@/lib/comments/rules";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

interface CommentsPanelProps {
  sessionId: string;
  questionId: string;
  /** The section's count setter (stable). */
  onCount: Dispatch<SetStateAction<number>>;
  /** Phones: the composer sticks to the bottom of the sheet. */
  sheet?: boolean;
  /** Discussion page (part 4): this comment's thread first, opened and highlighted. */
  focusId?: string | null;
}

/** Header with the sort, composer, list and "Voir plus" of one question's comments. */
export function CommentsPanel({ sessionId, questionId, onCount, sheet = false, focusId = null }: CommentsPanelProps) {
  const t = useCommentThread(sessionId, questionId, onCount, focusId);
  const { state } = t;

  // M3: a banned student reads and votes, but the composer gives way to the ban's end date
  const composer = state.bannedUntil ? (
    <p className="flex items-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
      <Ban className="size-4 shrink-0" aria-hidden="true" /> {banText(state.bannedUntil)}
    </p>
  ) : (
    <CommentComposer submitLabel="Publier" pending={t.posting} onSubmit={t.post} />
  );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium" aria-live="polite">
          {state.status === "ready" ? plural(state.total, "commentaire") : "Commentaires"}
        </p>
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={t.sort}
          onValueChange={(v) => v && t.changeSort(v as CommentSort)}
          aria-label="Trier les commentaires"
        >
          {COMMENT_SORTS.map((s) => (
            <ToggleGroupItem
              key={s}
              value={s}
              className="px-3 text-xs data-[state=on]:border-primary/40 data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
            >
              {SORT_LABELS[s]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {!sheet && composer}

      {state.status === "loading" && <CommentsSkeleton />}
      {state.status === "error" && (
        <div className="grid justify-items-start gap-2 rounded-xl border border-dashed p-4 text-sm">
          <p className="text-muted-foreground">{state.error}</p>
          <Button variant="outline" size="sm" onClick={t.retry}>
            Réessayer
          </Button>
        </div>
      )}
      {state.status === "ready" && state.comments.length === 0 && (
        <div className="grid justify-items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center">
          <MessageCircle className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground text-pretty">
            Personne n&apos;a encore commenté cette question. Sois le premier à aider les autres.
          </p>
        </div>
      )}
      {state.status === "ready" && state.comments.length > 0 && (
        <ul className="divide-y" aria-label="Commentaires">
          {state.comments.map((c) => (
            <li key={c.id}>
              <CommentThread
                sessionId={sessionId}
                comment={c}
                now={state.now}
                canModerate={state.canModerate}
                banned={state.bannedUntil !== null}
                thread={t}
                focus={state.focus?.rootId === c.id ? { replyId: state.focus.replyId } : null}
              />
            </li>
          ))}
        </ul>
      )}
      {state.status === "ready" && state.nextCursor && (
        <Button variant="ghost" size="sm" className="justify-self-center" loading={t.loadingMore} onClick={() => void t.loadMore()}>
          Voir plus de commentaires
        </Button>
      )}

      {sheet && (
        <div className={cn("sticky bottom-0 -mx-4 border-t bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]")}>{composer}</div>
      )}
    </div>
  );
}
