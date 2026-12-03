"use client";

import { ChevronDown, Clock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Highlight } from "@/components/sessions/exam/Highlight";
import { TypeBar } from "@/components/sessions/new/TypeBar";
import { moduleDot } from "@/components/sessions/new/module-style";
import { normalizeSearch } from "@/lib/sessions/exam-filters";
import { ExamCardActions } from "@/components/sessions/exam/ExamCardActions";
import { ExamStatusBadge } from "@/components/sessions/exam/ExamStatusBadge";
import type { ProgressState } from "@/components/sessions/exam/use-exam-progress";
import { EXAM_STATUS_LABELS, estimateExamMinutes, examLabel, periodLabel, type ExamView } from "@/lib/sessions/exams";
import { SOURCE_KIND_LABELS, formatDuration } from "@/lib/sessions/filters";
import { plural } from "@/lib/format";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";
import { cn } from "@/lib/utils";
import type { CatalogModule } from "@/types/session";

interface ExamCardProps {
  yearId: string;
  exam: ExamView;
  progressState: ProgressState;
  module: CatalogModule;
  /** 1-based position in "Mes examens", null when not chosen. */
  order: number | null;
  /** The tray is full and this exam isn't in it. */
  disabled: boolean;
  /** Flat grid (not grouped by module): the card shows its module. */
  showModule: boolean;
  /** Normalized search words to highlight. */
  terms: string[];
  onToggle: (examId: string) => void;
}

/** One past exam. The whole card toggles it; "Contenu" opens the courses it covers. */
export function ExamCard({ yearId, exam, progressState, module, order, disabled, showModule, terms, onToggle }: ExamCardProps) {
  const selected = order !== null;
  const courses = module.courses.filter((c) => exam.courseIds.includes(c.id));
  // Searched courses are hidden in "Contenu": show why the card matched
  const matchedCourses = terms.length > 0 ? courses.filter((c) => terms.some((t) => normalizeSearch(c.name).includes(t))) : [];
  const minutes = estimateExamMinutes([exam]);
  const label = examLabel(exam);
  const status = !exam.mine
    ? ""
    : exam.mine.status === "done"
      ? `, ${EXAM_STATUS_LABELS.done} : ${exam.mine.score} %`
      : exam.mine.status === "started"
        ? `, ${EXAM_STATUS_LABELS.started} : ${exam.mine.answered} sur ${exam.questionCount}`
        : `, ${EXAM_STATUS_LABELS.todo}`;

  const toggle = (
    <button
      type="button"
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      aria-label={`${label}, ${module.name}, ${plural(exam.questionCount, "question")}${exam.isNew ? ", nouveau" : ""}${status}`}
      onClick={() => !disabled && onToggle(exam.id)}
      className={cn(
        "grid w-full gap-3 rounded-t-2xl p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            <Highlight text={String(exam.examYear)} terms={terms} />
          </span>
          <Badge variant="secondary" className="font-semibold">
            <Highlight text={periodLabel(exam.period)} terms={terms} />
          </Badge>
          {exam.isNew && <Badge className="bg-primary/10 text-primary">Nouveau</Badge>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span aria-hidden="true" className="contents">
            <ExamStatusBadge mine={exam.mine} questionCount={exam.questionCount} state={progressState} />
          </span>
          <span
          aria-hidden="true"
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums transition-colors duration-150",
            selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
          )}
        >
          {selected ? <span className="motion-safe:animate-pop-in">{order}</span> : null}
          </span>
        </span>
      </span>

      {showModule && (
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span className={cn("size-2 shrink-0 rounded-full", moduleDot(module.index))} aria-hidden="true" />
          <span className="truncate">
            <Highlight text={module.name} terms={terms} />
          </span>
        </span>
      )}

      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="truncate font-medium">
          <Highlight text={exam.source.name} terms={terms} />
        </span>
        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[0.7rem] font-medium text-muted-foreground uppercase">
          <Highlight text={SOURCE_KIND_LABELS[exam.source.kind]} terms={terms} />
        </span>
      </span>

      {matchedCourses.length > 0 && (
        <span className="line-clamp-2 text-xs text-muted-foreground">
          Cours :{" "}
          {matchedCourses.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ", "}
              <Highlight text={c.name} terms={terms} />
            </span>
          ))}
        </span>
      )}

      <span className="grid gap-1.5">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="tabular-nums">
            <span className="font-semibold text-foreground">{exam.questionCount}</span> questions
            {exam.caseCount > 0 && ` · ${plural(exam.caseCount, "cas clinique")}`}
          </span>
          <span className="flex items-center gap-1 text-xs tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />≈ {formatDuration(minutes)}
          </span>
        </span>
        <TypeBar total={exam.questionCount} byType={exam.typeCounts} className="h-1.5" />
      </span>
    </button>
  );

  return (
    <div
      className={cn(
        "relative rounded-2xl border bg-card shadow-card transition-[border-color,box-shadow] duration-150 dark:shadow-none",
        !disabled && "hover:border-foreground/20",
        selected && "border-primary/60 ring-2 ring-primary/40 hover:border-primary/70",
      )}
    >
      {disabled ? (
        <Tooltip>
          <TooltipTrigger asChild>{toggle}</TooltipTrigger>
          <TooltipContent>{MAX_SESSION_EXAMS} examens maximum</TooltipContent>
        </Tooltip>
      ) : (
        toggle
      )}

      <Collapsible className="border-t border-border/60">
        <div className="flex items-center gap-1 pr-2">
          <CollapsibleTrigger className="group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-bl-2xl px-4 py-2 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            <span>Contenu · {courses.length} cours</span>
            <ChevronDown className="size-4 transition-transform duration-200 group-data-[state=open]:rotate-180" aria-hidden="true" />
          </CollapsibleTrigger>
          {exam.mine && <ExamCardActions yearId={yearId} examId={exam.id} label={label} mine={exam.mine} />}
        </div>
        <CollapsibleContent>
          <ul className="flex flex-wrap gap-1.5 px-4 pb-3" aria-label={`Cours de ${label}`}>
            {courses.map((course) => (
              <li key={course.id} className="max-w-full truncate rounded-full bg-secondary px-2.5 py-1 text-xs font-medium">
                <Highlight text={course.name} terms={terms} />
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
