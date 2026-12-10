"use client";

import { CaseQuestionItem } from "@/components/sessions/player/CaseQuestionItem";
import { CaseStatementCard } from "@/components/sessions/player/CaseStatementCard";
import { TEXT_CLASSES } from "@/components/sessions/player/use-text-size";
import { caseProgress, rowStatus } from "@/lib/sessions/case-view";
import { canEdit, type PlayerState } from "@/lib/sessions/player-state";
import type { ConfidenceLevel } from "@/types/player";

export interface CaseRowHandlers {
  onRow: (position: number) => void;
  onToggle: (position: number, label: string) => void;
  onEliminate: (position: number, label: string) => void;
  onConfidence: (position: number, level: ConfidenceLevel | null) => void;
  onText: (position: number, text: string) => void;
  onSelfAssess: (position: number, correct: boolean) => void;
  onFlag: (position: number) => void;
  onFavorite: (position: number) => void;
  onNote: (position: number) => void;
  onReport: (position: number) => void;
}

interface ClinicalCaseViewProps extends CaseRowHandlers {
  state: PlayerState;
  /** Positions of the case, in order. */
  positions: number[];
  caseNumber: number;
  textSize: number;
  assessing: boolean;
}

/**
 * A clinical case on one screen: its statement on top, then its questions as rows
 * "Question 1 … N" that open to the question (several may be open at once).
 */
export function ClinicalCaseView(props: ClinicalCaseViewProps) {
  const { state, positions, caseNumber, textSize } = props;
  const text = TEXT_CLASSES[textSize] ?? TEXT_CLASSES[0];
  const exam = state.timing === "EXAM";
  const hideResults = exam && !state.completed;
  const loaded = positions.map((p) => state.questions[p]).find(Boolean);
  const progress = caseProgress(positions, state.map, state.questions);
  const showScore = !hideResults && progress.corrected === progress.total;

  return (
    <article className="grid min-w-0 grid-cols-1 gap-3 motion-safe:animate-rise-in" aria-label={`Cas clinique ${caseNumber}`}>
      {loaded?.clinicalCase && (
        <CaseStatementCard
          caseNumber={caseNumber}
          examLabel={loaded.examLabel}
          statement={loaded.clinicalCase.statement}
          imageUrl={loaded.clinicalCase.imageUrl}
          imageAlt={loaded.clinicalCase.imageAlt}
          progress={progress}
          showScore={showScore}
          textClass={text.body}
        />
      )}

      <div className="grid min-w-0 grid-cols-1 gap-2">
        {positions.map((p, i) => {
          const q = state.questions[p];
          const entry = state.map[p - 1];
          return (
            <CaseQuestionItem
              key={p}
              index={i + 1}
              position={p}
              total={state.map.length}
              type={entry?.type ?? "QCM"}
              question={q}
              status={rowStatus(entry, q)}
              flagged={entry?.flagged ?? false}
              open={state.openRows.includes(p)}
              focused={state.position === p}
              hideResults={hideResults}
              editable={q ? canEdit(state, q) : false}
              exam={exam}
              completed={state.completed}
              dirty={Boolean(state.dirty[p])}
              textSize={textSize}
              assessing={props.assessing}
              onOpenChange={() => props.onRow(p)}
              onToggle={(label) => props.onToggle(p, label)}
              onEliminate={(label) => props.onEliminate(p, label)}
              onConfidence={(level) => props.onConfidence(p, level)}
              onText={(value) => props.onText(p, value)}
              onSelfAssess={(correct) => props.onSelfAssess(p, correct)}
              onFlag={() => props.onFlag(p)}
              onFavorite={() => props.onFavorite(p)}
              onNote={() => props.onNote(p)}
              onReport={() => props.onReport(p)}
            />
          );
        })}
      </div>

      {!state.completed && (
        <p className="px-1 text-sm text-muted-foreground tabular-nums">
          {progress.answered} / {progress.total} répondue{progress.answered > 1 ? "s" : ""}
          {!exam && progress.corrected < progress.total && " · « Voir les réponses » corrige tout le cas"}
        </p>
      )}
    </article>
  );
}
