"use client";

import { Eye } from "lucide-react";
import { useId, useState } from "react";

import { QuestionCard } from "@/components/sessions/player/QuestionCard";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { correctLabels, normalizeOptions, type QuestionFormValues } from "@/lib/admin/question-form";
import type { CaseInfo } from "@/lib/sessions/map";
import type { OptionStats, PlayerQuestion } from "@/types/player";

interface StudentPreviewProps {
  values: QuestionFormValues;
  number: number;
  total: number;
  courseName: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  examLabel: string;
  /** The case above the question, as the player shows it (null: standalone). */
  clinicalCase?: { id: string; statement: string; imageUrl: string | null; imageAlt: string | null; info: CaseInfo } | null;
  /** Students' choices, shown on the options with the correction (reports inbox). */
  optionStats?: OptionStats | null;
}

const NOOP = () => {};

/** The form as the player shows it, built with the player's own components. */
function toPlayerQuestion(p: StudentPreviewProps, withCorrection: boolean): PlayerQuestion {
  const { values } = p;
  const options = values.type === "QROC" ? [] : normalizeOptions(values.options).filter((o) => o.text !== "");
  return {
    position: p.number,
    questionId: "preview",
    type: values.type,
    statement: values.statement.trim() || "L'énoncé apparaîtra ici.",
    imageUrl: values.imageUrl || null,
    imageAlt: values.imageAlt.trim() || null,
    options: options.map((o) => ({ label: o.label, text: o.text })),
    courseName: p.courseName,
    examLabel: p.examLabel,
    clinicalCase: p.clinicalCase
      ? { id: p.clinicalCase.id, statement: p.clinicalCase.statement, imageUrl: p.clinicalCase.imageUrl, imageAlt: p.clinicalCase.imageAlt }
      : null,
    favorite: false,
    note: null,
    answer: { selected: [], text: "", eliminated: [], confidence: null, answered: false },
    correction: withCorrection
      ? {
          correctLabels: correctLabels(options),
          isCorrect: null,
          explanation: values.explanation.trim() || null,
          modelAnswer: values.answerText.trim() || null,
          optionStats: p.optionStats ?? null,
          // No comments section in the admin preview
          commentCount: null,
        }
      : null,
  };
}

/** "Aperçu étudiant": the question, then (switch) the correction students get after answering. */
export function StudentPreview(props: StudentPreviewProps) {
  const [withCorrection, setWithCorrection] = useState(true);
  const switchId = useId();
  return (
    <section aria-label="Aperçu étudiant" className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow flex items-center gap-1.5">
          <Eye className="size-3.5" aria-hidden="true" /> Aperçu étudiant
        </p>
        <div className="flex items-center gap-2">
          <Switch id={switchId} checked={withCorrection} onCheckedChange={setWithCorrection} />
          <Label htmlFor={switchId} className="text-xs font-normal text-muted-foreground">
            Correction
          </Label>
        </div>
      </div>
      {/* inert: the preview is looked at, never clicked or tabbed into */}
      <div inert>
        <QuestionCard
          question={toPlayerQuestion(props, withCorrection)}
          total={props.total}
          caseInfo={props.clinicalCase?.info ?? null}
          editable={false}
          exam
          completed={false}
          dirty={false}
          textSize={0}
          assessing={false}
          focusOnMount={false}
          onToggle={NOOP}
          onEliminate={NOOP}
          onConfidence={NOOP}
          onText={NOOP}
          onSelfAssess={NOOP}
          onNote={NOOP}
          onReport={NOOP}
        />
      </div>
    </section>
  );
}
