"use client";

import { SearchX, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/shared/Spinner";
import { useAnimatedNumber } from "@/components/sessions/new/use-animated-number";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import type { QuestionKind } from "@/lib/question-types";
import { QUESTION_KINDS, type RelaxKey, type RelaxSuggestion } from "@/lib/sessions/filters";
import { cn } from "@/lib/utils";

const BAR_FILL: Record<QuestionKind, string> = {
  QCM: "fill-qcm",
  QCS: "fill-qcs",
  QROC: "fill-qroc",
  CAS_CLINIQUE: "fill-cas-clinique",
};
const LEGEND_DOT: Record<QuestionKind, string> = {
  QCM: "bg-qcm",
  QCS: "bg-qcs",
  QROC: "bg-qroc",
  CAS_CLINIQUE: "bg-cas-clinique",
};

interface MatchCounterProps {
  hasCourses: boolean;
  total: number;
  byType: Partial<Record<QuestionKind, number>>;
  pending: boolean;
  error: string | null;
  suggestions: RelaxSuggestion[];
  onRelax: (key: RelaxKey) => void;
  className?: string;
}

/** "142 questions correspondent", their mix by type, and one-tap fixes when nothing matches. */
export function MatchCounter({ hasCourses, total, byType, pending, error, suggestions, onRelax, className }: MatchCounterProps) {
  const shown = useAnimatedNumber(total);

  if (!hasCourses) {
    return (
      <div className={cn("grid gap-1 text-center", className)}>
        <p className="text-4xl font-semibold tracking-tight text-muted-foreground/40 tabular-nums">0</p>
        <p className="text-sm text-muted-foreground">Choisis au moins un cours</p>
      </div>
    );
  }

  return (
    <div className={cn("grid gap-3", className)}>
      <div className="grid gap-0.5 text-center">
        {/* Announced once with the final value; the animated number is visual only */}
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {pending ? "Mise à jour du nombre de questions…" : `${total} question${total > 1 ? "s" : ""}`}
        </p>
        <p
          aria-hidden="true"
          className={cn(
            "flex items-center justify-center gap-2 text-4xl font-semibold tracking-tight tabular-nums transition-opacity duration-150",
            pending && "opacity-60",
            total === 0 && !pending && "text-muted-foreground",
          )}
        >
          {shown}
          {pending && <Spinner className="size-4 text-muted-foreground" />}
        </p>
        <p className="text-sm text-muted-foreground" aria-hidden="true">
          {total === 1 ? "question correspond" : "questions correspondent"}
        </p>
      </div>

      {total > 0 && <CompositionBar total={total} byType={byType} />}
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {total === 0 && !pending && <EmptyHelp suggestions={suggestions} onRelax={onRelax} />}
    </div>
  );
}

function CompositionBar({ total, byType }: { total: number; byType: Partial<Record<QuestionKind, number>> }) {
  const parts = QUESTION_KINDS.filter((k) => (byType[k] ?? 0) > 0);
  const widths = parts.map((k) => ((byType[k] ?? 0) / total) * 100);
  const offsets = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className="grid gap-2">
      <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-2 w-full overflow-hidden rounded-full" aria-hidden="true">
        <rect width="100" height="6" className="fill-muted" />
        {parts.map((kind, i) => (
          <rect key={kind} x={offsets[i]} width={widths[i]} height="6" className={BAR_FILL[kind]} />
        ))}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {parts.map((kind) => (
          <li key={kind} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", LEGEND_DOT[kind])} aria-hidden="true" />
            {TYPE_FILTER_META[kind].label}
            <span className="font-semibold text-foreground tabular-nums">{byType[kind]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmptyHelp({ suggestions, onRelax }: { suggestions: RelaxSuggestion[]; onRelax: (key: RelaxKey) => void }) {
  return (
    <div className="grid gap-2 rounded-xl border border-dashed p-3 text-sm">
      <p className="flex items-start gap-2 text-muted-foreground">
        <SearchX className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Aucune question ne correspond. Élargis les années ou ajoute des cours.
      </p>
      {suggestions.length > 0 && (
        <ul className="grid gap-1.5">
          {suggestions.map((s) => (
            <li key={s.key}>
              <Button variant="secondary" size="sm" className="w-full justify-between rounded-lg" onClick={() => onRelax(s.key)}>
                <span className="flex items-center gap-1.5">
                  <Wand2 className="text-primary" aria-hidden="true" />
                  {s.label}
                </span>
                <span className="tabular-nums text-muted-foreground">→ {s.count}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
