"use client";

import { Hand } from "lucide-react";
import type { Ref } from "react";

import { CommentsSection } from "@/components/sessions/player/comments/CommentsSection";
import { ConfidencePicker } from "@/components/sessions/player/ConfidencePicker";
import { CorrectionPanel } from "@/components/sessions/player/CorrectionPanel";
import { QuestionImage } from "@/components/sessions/player/ImageViewer";
import { OptionItem, type OptionLook } from "@/components/sessions/player/OptionItem";
import { QrocAnswer } from "@/components/sessions/player/QrocAnswer";
import { TEXT_CLASSES } from "@/components/sessions/player/use-text-size";
import { FormattedText } from "@/components/shared/FormattedText";
import { defaultImageAlt } from "@/lib/admin/content-image";
import { optionState } from "@/lib/sessions/reveal";
import { cn } from "@/lib/utils";
import type { ConfidenceLevel, PlayerQuestion } from "@/types/player";

const HINTS = { QCM: "Plusieurs réponses possibles", QCS: "Une seule réponse", QROC: "Réponse courte" } as const;

export interface QuestionBodyProps {
  question: PlayerQuestion;
  editable: boolean;
  exam: boolean;
  completed: boolean;
  dirty: boolean;
  textSize: number;
  assessing: boolean;
  /** "h1" for the standalone card, "h3" inside a clinical case row. */
  titleAs?: "h1" | "h3";
  titleRef?: Ref<HTMLHeadingElement>;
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

/** Statement, image, answer area and correction of one question (standalone card and case rows). */
export function QuestionBody(props: QuestionBodyProps) {
  const { question: q, editable, exam, completed, textSize, titleAs: Title = "h1", titleRef, dirty, assessing } = props;
  const { onToggle, onEliminate, onConfidence, onText, onSelfAssess, onNote, onReport } = props;
  const text = TEXT_CLASSES[textSize] ?? TEXT_CLASSES[0];
  const showConfidence = q.type !== "QROC" && editable && q.answer.selected.length > 0;

  return (
    <>
      <div className="grid gap-1.5">
        <Title ref={titleRef} tabIndex={-1} className={cn("font-semibold leading-snug tracking-tight text-pretty outline-none", text.statement)}>
          <FormattedText text={q.statement} />
        </Title>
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
          id={`qroc-answer-${q.position}`}
          text={q.answer.text}
          editable={editable}
          exam={exam}
          saved={q.answer.answered && !dirty}
          correction={q.correction}
          canSelfAssess={!exam || completed}
          assessing={assessing}
          textClass={text.body}
          onText={onText}
          onSelfAssess={onSelfAssess}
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
              onToggle={() => onToggle(o.label)}
              onEliminate={() => onEliminate(o.label)}
            />
          ))}
        </div>
      )}

      {showConfidence && <ConfidencePicker value={q.answer.confidence} onChange={onConfidence} />}

      {q.correction && (
        <CorrectionPanel
          type={q.type}
          correction={q.correction}
          selected={q.answer.selected}
          confidence={q.answer.confidence}
          textClass={text.body}
          hasNote={Boolean(q.note)}
          onNote={onNote}
          onReport={onReport}
        />
      )}
      {q.correction?.optionStats && (
        <p className="text-xs text-muted-foreground">Statistiques sur {q.correction.optionStats.total} réponses d&apos;étudiants.</p>
      )}
      {q.correction && q.correction.commentCount !== null && (
        <CommentsSection questionId={q.questionId} initialCount={q.correction.commentCount} position={q.position} />
      )}
    </>
  );
}
