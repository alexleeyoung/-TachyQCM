"use client";

import { Hand, NotebookPen } from "lucide-react";
import { useEffect, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { ClinicalCaseCard } from "@/components/sessions/player/ClinicalCaseCard";
import { ConfidencePicker } from "@/components/sessions/player/ConfidencePicker";
import { CorrectionPanel } from "@/components/sessions/player/CorrectionPanel";
import { QuestionImage } from "@/components/sessions/player/ImageViewer";
import { OptionItem, type OptionLook } from "@/components/sessions/player/OptionItem";
import { QrocAnswer } from "@/components/sessions/player/QrocAnswer";
import { TEXT_CLASSES } from "@/components/sessions/player/use-text-size";
import { FormattedText } from "@/components/shared/FormattedText";
import { defaultImageAlt } from "@/lib/admin/content-image";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import type { CaseInfo } from "@/lib/sessions/map";
import { optionState } from "@/lib/sessions/reveal";
import { cn } from "@/lib/utils";
import type { ConfidenceLevel, PlayerQuestion } from "@/types/player";

const HINTS = { QCM: "Plusieurs réponses possibles", QCS: "Une seule réponse", QROC: "Réponse courte" } as const;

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

function lookOf(q: PlayerQuestion, label: string): OptionLook {
  const { selected, eliminated } = q.answer;
  if (q.correction) return optionState(label, selected, q.correction.correctLabels);
  if (eliminated.includes(label)) return "eliminated";
  return selected.includes(label) ? "selected" : "idle";
}

/** One question: eyebrow, clinical case, statement, image, answer area and correction. */
export function QuestionCard(props: QuestionCardProps) {
  const { question: q, total, caseInfo, editable, exam, completed, textSize, focusOnMount = true } = props;
  const text = TEXT_CLASSES[textSize] ?? TEXT_CLASSES[0];
  const meta = TYPE_FILTER_META[caseInfo ? "CAS_CLINIQUE" : q.type];
  const title = useRef<HTMLHeadingElement>(null);

  // Screen readers: move to the new question
  useEffect(() => {
    if (focusOnMount) title.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  const showConfidence = q.type !== "QROC" && editable && q.answer.selected.length > 0;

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
          <span className="text-xs text-muted-foreground">
            {q.examLabel}
          </span>
          {q.note && (
            <button type="button" onClick={props.onNote} className="ml-auto text-muted-foreground hover:text-foreground" aria-label="Voir ma note">
              <NotebookPen className="size-4" aria-hidden="true" />
            </button>
          )}
        </header>

        <div className="grid gap-1.5">
          <h1 ref={title} tabIndex={-1} className={cn("font-semibold leading-snug tracking-tight text-pretty outline-none", text.statement)}>
            <FormattedText text={q.statement} />
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <span>{HINTS[q.type]}</span>
            <span className="text-xs">{q.courseName}</span>
            {editable && q.type !== "QROC" && (
              <span className="flex items-center gap-1 text-xs md:hidden">
                <Hand className="size-3" aria-hidden="true" /> Appui long pour barrer
              </span>
            )}
          </p>
        </div>

        {q.imageUrl && <QuestionImage src={q.imageUrl} alt={q.imageAlt ?? defaultImageAlt("question", q.position)} />}

        {q.type === "QROC" ? (
          <QrocAnswer
            text={q.answer.text}
            editable={editable}
            exam={exam}
            saved={q.answer.answered && !props.dirty}
            correction={q.correction}
            canSelfAssess={!exam || completed}
            assessing={props.assessing}
            textClass={text.body}
            onText={props.onText}
            onSelfAssess={props.onSelfAssess}
          />
        ) : (
          <div role={q.type === "QCS" ? "radiogroup" : "group"} aria-label="Options" className="grid gap-2">
            {q.options.map((o) => (
              <OptionItem
                key={o.label}
                label={o.label}
                text={o.text}
                look={lookOf(q, o.label)}
                single={q.type === "QCS"}
                editable={editable}
                textClass={text.body}
                share={q.correction?.optionStats?.byLabel[o.label] ?? (q.correction?.optionStats ? 0 : null)}
                onToggle={() => props.onToggle(o.label)}
                onEliminate={() => props.onEliminate(o.label)}
              />
            ))}
          </div>
        )}

        {showConfidence && <ConfidencePicker value={q.answer.confidence} onChange={props.onConfidence} />}

        {q.correction && (
          <CorrectionPanel
            type={q.type}
            correction={q.correction}
            selected={q.answer.selected}
            confidence={q.answer.confidence}
            textClass={text.body}
            onNote={props.onNote}
            onReport={props.onReport}
          />
        )}
        {q.correction?.optionStats && (
          <p className="text-xs text-muted-foreground">Statistiques sur {q.correction.optionStats.total} réponses d&apos;étudiants.</p>
        )}
      </div>
    </article>
  );
}
