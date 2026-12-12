"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, COMMENT_MIN, normalizeBody } from "@/lib/comments/rules";
import { cn } from "@/lib/utils";

interface CommentComposerProps {
  /** Edit mode: the text being edited (kept after saving; the parent closes the edit). */
  initial?: string;
  /** New text started with this ("@Amine B. " on a reply to a reply); emptied after posting. */
  prefill?: string;
  submitLabel: string;
  pending: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  /** Replies: a smaller field. */
  compact?: boolean;
  /** Returns true when saved (the field is then emptied, or the edit closed by the parent). */
  onSubmit: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}

/** Textarea with a counter; Ctrl + Enter publishes. Used to post, to reply and to edit. */
export function CommentComposer({
  initial,
  prefill = "",
  submitLabel,
  pending,
  autoFocus,
  placeholder = "Partage une explication, une source, un piège…",
  ariaLabel,
  compact = false,
  onSubmit,
  onCancel,
}: CommentComposerProps) {
  const editing = initial !== undefined;
  const [body, setBody] = useState(initial ?? prefill);
  const ref = useRef<HTMLTextAreaElement>(null);
  const counterId = useId();
  const length = normalizeBody(body).length;
  const tooLong = length > COMMENT_MAX;
  const ready = length >= COMMENT_MIN && !tooLong && !pending;

  // A focused field starts with the caret after the text (after "@Amine B. ")
  useEffect(() => {
    const el = ref.current;
    if (!autoFocus || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  const submit = async () => {
    if (!ready) return;
    if ((await onSubmit(body)) && !editing) setBody("");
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
        ref={ref}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel ?? (editing ? "Modifier ton commentaire" : "Écrire un commentaire")}
        aria-describedby={counterId}
        rows={editing ? 4 : compact ? 2 : 3}
        className={cn("resize-y text-[15px]", compact ? "min-h-16" : "min-h-20")}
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
