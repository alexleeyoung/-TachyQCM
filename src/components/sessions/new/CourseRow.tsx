"use client";

import { Check, Flame } from "lucide-react";

import { Highlight } from "@/components/sessions/exam/Highlight";
import { masteryLevel, type MasteryLevel } from "@/lib/sessions/insights";
import { cn } from "@/lib/utils";
import type { BuilderCourse } from "@/types/session";

const MASTERY_TEXT: Record<MasteryLevel, string> = { low: "text-wrong", medium: "text-qroc", high: "text-correct" };
const MASTERY_DOT: Record<MasteryLevel, string> = { low: "bg-wrong", medium: "bg-qroc", high: "bg-correct" };

interface CourseRowProps {
  course: BuilderCourse;
  count: number;
  selected: boolean;
  terms: string[];
  onToggle: () => void;
}

/** One course of the panel: checkbox, name, mastery, "souvent tombé", matching questions. */
export function CourseRow({ course, count, selected, terms, onToggle }: CourseRowProps) {
  const level = course.mastery ? masteryLevel(course.mastery.rate) : null;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      title={course.name}
      className={cn(
        "flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm transition-[background-color,opacity] duration-150 outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-10",
        selected && "bg-primary/6 hover:bg-primary/10 dark:bg-primary/10",
        count === 0 && !selected && "text-muted-foreground opacity-60",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150",
          selected ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background",
        )}
      >
        {selected && <Check className="size-3 motion-safe:animate-pop-in" strokeWidth={3.5} />}
      </span>
      <span className={cn("line-clamp-2 min-w-0 flex-1 break-words", selected && "font-medium")}>
        <Highlight text={course.name} terms={terms} />
      </span>
      {course.hot && (
        <span className="inline-flex shrink-0 text-qroc" title="Souvent tombé aux examens">
          <Flame className="size-3.5" aria-hidden="true" />
          <span className="sr-only">, souvent tombé</span>
        </span>
      )}
      {level && course.mastery && (
        <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums", MASTERY_TEXT[level])}>
          <span className={cn("size-1.5 rounded-full", MASTERY_DOT[level])} aria-hidden="true" />
          {course.mastery.rate} %<span className="sr-only"> de réussite</span>
        </span>
      )}
      <span className="w-8 shrink-0 text-right text-xs font-semibold text-muted-foreground tabular-nums">
        {count}
        <span className="sr-only"> questions</span>
      </span>
    </button>
  );
}
