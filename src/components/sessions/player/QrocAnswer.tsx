"use client";

import { Check, X } from "lucide-react";

import { FormattedText } from "@/components/shared/FormattedText";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { QROC_MAX } from "@/lib/validations/player";
import { cn } from "@/lib/utils";
import type { Correction } from "@/types/player";

interface QrocAnswerProps {
  /** Id of the text field (several QROC can be on screen in a clinical case). */
  id?: string;
  text: string;
  editable: boolean;
  /** Exam: saved when leaving the question. */
  exam: boolean;
  saved: boolean;
  correction: Correction | null;
  canSelfAssess: boolean;
  assessing: boolean;
  textClass: string;
  onText: (text: string) => void;
  onSelfAssess: (correct: boolean) => void;
}

/** Short open answer → model answer → "J'avais juste / faux". */
export function QrocAnswer(props: QrocAnswerProps) {
  const { id = "qroc-answer", text, editable, exam, saved, correction, canSelfAssess, assessing, textClass } = props;
  return (
    <div className="grid gap-3">
      {editable ? (
        <div className="grid gap-1.5">
          <label htmlFor={id} className="text-sm font-medium">
            Ta réponse
          </label>
          <Textarea
            id={id}
            value={text}
            maxLength={QROC_MAX}
            onChange={(e) => props.onText(e.target.value)}
            placeholder="Écris ta réponse courte…"
            className={cn("min-h-28 rounded-xl", textClass)}
          />
          <p className="flex justify-between text-xs text-muted-foreground">
            <span>{exam ? (saved ? "Enregistrée" : "Enregistrée quand tu changes de question") : "Puis compare avec la réponse attendue"}</span>
            <span className="tabular-nums">
              {text.length} / {QROC_MAX}
            </span>
          </p>
        </div>
      ) : (
        <div className="grid gap-1 rounded-xl border bg-muted/30 p-3">
          <p className="eyebrow">Ta réponse</p>
          <p className={cn("whitespace-pre-line", textClass, !text && "text-muted-foreground italic")}>{text || "Pas de réponse"}</p>
        </div>
      )}

      {correction && (
        <div className="grid gap-1 rounded-xl border border-correct/30 bg-correct/6 p-3 motion-safe:animate-rise-in">
          <p className="eyebrow text-correct">Réponse attendue</p>
          <p className={textClass}>
            <FormattedText text={correction.modelAnswer ?? "Réponse attendue non renseignée."} />
          </p>
        </div>
      )}

      {correction && correction.isCorrect === null && canSelfAssess && (
        <div className="grid gap-2 rounded-xl border p-3">
          <p className="text-sm font-medium">Ta réponse était-elle juste ?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-11 rounded-xl border-correct/40 text-correct" loading={assessing} onClick={() => props.onSelfAssess(true)}>
              <Check /> J&apos;avais juste
            </Button>
            <Button variant="outline" className="h-11 rounded-xl border-wrong/40 text-wrong" disabled={assessing} onClick={() => props.onSelfAssess(false)}>
              <X /> J&apos;avais faux
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
