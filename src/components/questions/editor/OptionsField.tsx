"use client";

import { Check, Plus, X } from "lucide-react";
import type { ClipboardEvent, KeyboardEvent, RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { labelAt, MAX_OPTIONS, OPTION_MAX, type OptionDraft, type OptionIssue } from "@/lib/admin/question-form";
import { cn } from "@/lib/utils";

interface OptionsFieldProps {
  options: OptionDraft[];
  single: boolean;
  /** Shown after a save attempt. */
  issues: OptionIssue[];
  inputs: RefObject<(HTMLTextAreaElement | null)[]>;
  disabled: boolean;
  onText: (index: number, text: string) => void;
  onToggle: (index: number) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
  /** Several options pasted into one row: true when handled. */
  onPasteMany: (index: number, text: string) => boolean;
  /** Enter in the last row: go on to the explanation. */
  onLeave: () => void;
}

/**
 * Propositions A–E. The correct mark is a toggle on the right (out of the Tab order:
 * Alt + letter does it from the keyboard); Enter moves to the next row.
 */
export function OptionsField(props: OptionsFieldProps) {
  const { options, single, issues, inputs, disabled } = props;
  const listIssues = issues.filter((i) => i.index === null);

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>, index: number) {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const next = inputs.current[index + 1];
    if (next) next.focus();
    else props.onLeave();
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>, index: number) {
    if (props.onPasteMany(index, e.clipboardData.getData("text"))) e.preventDefault();
  }

  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-medium">Propositions</span>
        <span className="text-xs text-muted-foreground">
          <Check className="inline size-3.5 align-[-2px]" aria-hidden="true" /> = juste · <Kbd>Alt</Kbd> + <Kbd>A</Kbd>…<Kbd>E</Kbd>
        </span>
      </legend>
      <ol className="grid gap-2">
        {options.map((o, i) => {
          const label = labelAt(i);
          const rowIssue = issues.find((x) => x.index === i);
          return (
            <li key={i} className="grid gap-1">
              <div className="flex items-start gap-2">
                <span
                  className={cn(
                    "mt-1 flex size-8 shrink-0 items-center justify-center text-sm font-semibold transition-colors",
                    single ? "rounded-full" : "rounded-lg",
                    o.isCorrect ? "bg-correct text-white dark:text-background" : "bg-muted text-foreground",
                  )}
                  aria-hidden="true"
                >
                  {label}
                </span>
                <Textarea
                  ref={(el) => {
                    inputs.current[i] = el;
                  }}
                  rows={1}
                  value={o.text}
                  maxLength={OPTION_MAX}
                  aria-label={`Proposition ${label}${o.isCorrect ? " (juste)" : ""}`}
                  aria-invalid={rowIssue ? true : undefined}
                  placeholder={i === 0 ? "Proposition A… (colle « A. … B. … » pour tout remplir)" : `Proposition ${label}`}
                  onChange={(e) => props.onText(i, e.target.value)}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  onPaste={(e) => onPaste(e, i)}
                  className="min-h-10 flex-1 resize-none"
                />
                <Button
                  type="button"
                  variant={o.isCorrect ? "default" : "outline"}
                  size="icon"
                  tabIndex={-1}
                  aria-pressed={o.isCorrect}
                  aria-label={`${label} juste (Alt + ${label})`}
                  title={`Juste (Alt + ${label})`}
                  onClick={() => props.onToggle(i)}
                  className={cn("mt-0.5 shrink-0", o.isCorrect && "bg-correct text-white hover:bg-correct/90 dark:text-background")}
                >
                  <Check />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  tabIndex={-1}
                  aria-label={`Supprimer la proposition ${label}`}
                  title="Supprimer (les suivantes remontent)"
                  disabled={options.length <= 2}
                  onClick={() => props.onRemove(i)}
                  className="mt-0.5 shrink-0 text-muted-foreground"
                >
                  <X />
                </Button>
              </div>
              {rowIssue && <p className="pl-10 text-xs text-destructive">{rowIssue.message}</p>}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {options.length < MAX_OPTIONS && (
          <Button type="button" variant="ghost" size="sm" tabIndex={-1} onClick={props.onAdd} className="text-muted-foreground">
            <Plus /> Ajouter {labelAt(options.length)}
            <span className="text-xs">
              (<Kbd>Alt</Kbd> + <Kbd>↓</Kbd>)
            </span>
          </Button>
        )}
        {listIssues.map((issue) => (
          <p key={issue.message} className="text-xs text-destructive">
            {issue.message}
          </p>
        ))}
      </div>
    </fieldset>
  );
}
