import { CircleCheck, CircleHelp, CircleX, Flag, TriangleAlert } from "lucide-react";

import { NoteIcon } from "@/components/sessions/player/NoteIcon";
import { FormattedText } from "@/components/shared/FormattedText";
import { Button } from "@/components/ui/button";
import { revealDetail, revealSummary } from "@/lib/sessions/reveal";
import { cn } from "@/lib/utils";
import type { ConfidenceLevel, Correction, PlayerQuestionType } from "@/types/player";

interface CorrectionPanelProps {
  type: PlayerQuestionType;
  correction: Correction;
  selected: string[];
  confidence: ConfidenceLevel | null;
  textClass: string;
  hasNote: boolean;
  onNote: () => void;
  onReport: () => void;
}

function Title({ isCorrect, type }: { isCorrect: boolean | null; type: PlayerQuestionType }) {
  if (isCorrect === null) {
    return (
      <p className="flex items-center gap-2 font-semibold">
        <CircleHelp className="size-5 text-muted-foreground" aria-hidden="true" />
        {type === "QROC" ? "Compare avec la réponse attendue" : "Correction"}
      </p>
    );
  }
  return (
    <p className={cn("flex items-center gap-2 font-semibold", isCorrect ? "text-correct" : "text-wrong")}>
      {isCorrect ? <CircleCheck className="size-5" aria-hidden="true" /> : <CircleX className="size-5" aria-hidden="true" />}
      {isCorrect ? "Bonne réponse !" : "Réponse incorrecte"}
    </p>
  );
}

/** Result, detail, explanation (or its empty state) and the note / report links. */
export function CorrectionPanel({ type, correction, selected, confidence, textClass, hasNote, onNote, onReport }: CorrectionPanelProps) {
  const { isCorrect } = correction;
  const answered = selected.length > 0 || type === "QROC";
  const sureButWrong = confidence === "SURE" && isCorrect === false;
  return (
    <section
      aria-label="Correction"
      className={cn(
        "grid gap-3 rounded-2xl border p-4 motion-safe:animate-rise-in",
        isCorrect === true && "border-correct/30 bg-correct/6",
        isCorrect === false && "border-wrong/30 bg-wrong/5",
        isCorrect === null && "bg-muted/40",
      )}
    >
      <div className="grid gap-1">
        <Title isCorrect={isCorrect} type={type} />
        {type !== "QROC" && answered && (
          <p className="text-sm text-muted-foreground">{revealDetail(revealSummary(selected, correction.correctLabels))}</p>
        )}
        {type !== "QROC" && !answered && (
          <p className="text-sm text-muted-foreground">Non répondue · bonnes réponses : {correction.correctLabels.join(", ")}</p>
        )}
        {sureButWrong && (
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-qroc">
            <TriangleAlert className="size-4" aria-hidden="true" /> Tu étais sûr·e : à revoir en priorité.
          </p>
        )}
      </div>
      <div className="grid gap-1.5 border-t pt-3">
        <p className="eyebrow">Explication</p>
        {correction.explanation ? (
          <p className={cn("leading-relaxed text-pretty", textClass)}>
            <FormattedText text={correction.explanation} />
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Pas encore d&apos;explication pour cette question.</p>
        )}
      </div>
      <div className="flex flex-wrap gap-1 border-t pt-2">
        <Button variant="ghost" size="sm" onClick={onNote} aria-label={hasNote ? "Ma note (1 note enregistrée)" : undefined}>
          <NoteIcon hasNote={hasNote} /> Ma note
        </Button>
        <Button variant="ghost" size="sm" onClick={onReport}>
          <Flag /> Signaler une erreur
        </Button>
      </div>
    </section>
  );
}
