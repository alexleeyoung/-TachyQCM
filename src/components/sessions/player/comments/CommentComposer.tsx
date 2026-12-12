"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, COMMENT_MIN, normalizeBody } from "@/lib/comments/rules";
import { cn } from "@/lib/utils";

interface CommentComposerProps {
  initial?: string;
  submitLabel: string;
  pending: boolean;
  autoFocus?: boolean;
  /** Returns true when saved (the field is then emptied, or the edit closed by the parent). */
  onSubmit: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}

/** Textarea with a counter; Ctrl + Enter publishes. Used to post and to edit. */
export function CommentComposer({ initial = "", submitLabel, pending, autoFocus, onSubmit, onCancel }: CommentComposerProps) {
  const [body, setBody] = useState(initial);
  const counterId = useId();
  const length = normalizeBody(body).length;
  const tooLong = length > COMMENT_MAX;
  const ready = length >= COMMENT_MIN && !tooLong && !pending;

  const submit = async () => {
    if (!ready) return;
    if ((await onSubmit(body)) && !initial) setBody("");
  };

  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder="Partage une explication, une source, un piège…"
        aria-label={initial ? "Modifier ton commentaire" : "Écrire un commentaire"}
        aria-describedby={counterId}
        autoFocus={autoFocus}
        rows={initial ? 4 : 3}
        className="min-h-20 resize-y text-[15px]"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={counterId} className={cn("text-xs tabular-nums text-muted-foreground", tooLong && "font-medium text-wrong")}>
          {length} / {COMMENT_MAX}
          <span className="max-md:hidden"> · Ctrl + Entrée pour publier</span>
        </span>
        <div className="flex gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
              Annuler
            </Button>
          )}
          <Button type="submit" size="sm" disabled={!ready} loading={pending}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
