"use client";

import { NotebookPen } from "lucide-react";
import { useEffect, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { ClinicalCaseCard } from "@/components/sessions/player/ClinicalCaseCard";
import { QuestionBody } from "@/components/sessions/player/QuestionBody";
import { TEXT_CLASSES } from "@/components/sessions/player/use-text-size";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import type { CaseInfo } from "@/lib/sessions/map";
import { cn } from "@/lib/utils";
import type { ConfidenceLevel, PlayerQuestion } from "@/types/player";

interface QuestionCardProps {
  question: PlayerQuestion;
  total: number;
  caseInfo: CaseInfo | null;
  editable: boolean;
  exam: boolean;
  completed: boolean;
  dirty: boolean;
  textSize: number;
  assessing: boolean;
  /** Moves focus to the statement on mount (player); the editor preview turns it off. */
  focusOnMount?: boolean;
  onToggle: (label: string) => void;
  onEliminate: (label: string) => void;
  onConfidence: (level: ConfidenceLevel | null) => void;
  onText: (text: string) => void;
  onSelfAssess: (correct: boolean) => void;
  onNote: () => void;
  onReport: () => void;
}

/** One question: eyebrow, clinical case, statement, image, answer area and correction. */
export function QuestionCard(props: QuestionCardProps) {
  const { question: q, total, caseInfo, focusOnMount = true } = props;
  const text = TEXT_CLASSES[props.textSize] ?? TEXT_CLASSES[0];
  const meta = TYPE_FILTER_META[caseInfo ? "CAS_CLINIQUE" : q.type];
  const title = useRef<HTMLHeadingElement>(null);

  // Screen readers: move to the new question
  useEffect(() => {
    if (focusOnMount) title.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  return (
    <article className="grid gap-4 motion-safe:animate-rise-in">
      {q.clinicalCase && caseInfo && (
        <ClinicalCaseCard
          statement={q.clinicalCase.statement}
          imageUrl={q.clinicalCase.imageUrl}
          imageAlt={q.clinicalCase.imageAlt}
          info={caseInfo}
          textClass={text.body}
        />
      )}

      <div className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-6">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="eyebrow">
            Question <span className="text-sm text-foreground tabular-nums">{String(q.position).padStart(2, "0")}</span> / {total}
          </p>
          <Badge variant="outline" className={cn("gap-1", meta.text)}>
            <meta.icon aria-hidden="true" /> {q.type}
          </Badge>
          <span className="text-xs text-muted-foreground">{q.examLabel}</span>
          {q.note && (
            <button type="button" onClick={props.onNote} className="ml-auto text-muted-foreground hover:text-foreground" aria-label="Voir ma note">
              <NotebookPen className="size-4" aria-hidden="true" />
            </button>
          )}
        </header>

        <QuestionBody {...props} titleRef={title} />
      </div>
    </article>
  );
}
