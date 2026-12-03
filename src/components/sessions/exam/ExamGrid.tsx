"use client";

import { ChevronDown, SearchX, Wand2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ExamCard } from "@/components/sessions/exam/ExamCard";
import { moduleDot } from "@/components/sessions/new/module-style";
import { plural } from "@/lib/format";
import type { ExamRelaxKey, ExamRelaxSuggestion } from "@/lib/sessions/exam-filters";
import type { ProgressState } from "@/components/sessions/exam/use-exam-progress";
import type { ExamView } from "@/lib/sessions/exams";
import { cn } from "@/lib/utils";
import type { CatalogModule } from "@/types/session";

/** Cards shown per module before "Voir les N autres". */
export const EXAMS_PER_MODULE = 9;
/** Cards shown in the flat grid before "Voir les N autres". */
export const EXAMS_FLAT = 24;

const FLAT = "__flat";

interface ExamGridProps {
  yearId: string;
  progressState: ProgressState;
  /** Every module of the catalog, in the year's order. */
  modules: CatalogModule[];
  /** Exams to show: already filtered and sorted. */
  exams: ExamView[];
  /** Grouped by module ("Par module"), else one flat grid. */
  grouped: boolean;
  /** Normalized search words to highlight. */
  terms: string[];
  /** Chosen exam ids, in session order. */
  selected: string[];
  full: boolean;
  onToggle: (examId: string) => void;
}

export function ExamGrid({ yearId, progressState, modules, exams, grouped, terms, selected, full, onToggle }: ExamGridProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const expand = (key: string) => setExpanded((prev) => new Set(prev).add(key));

  const card = (exam: ExamView, module: CatalogModule) => {
    const index = selected.indexOf(exam.id);
    return (
      <li key={exam.id}>
        <ExamCard
          yearId={yearId}
          exam={exam}
          progressState={progressState}
          module={module}
          order={index === -1 ? null : index + 1}
          disabled={full && index === -1}
          showModule={!grouped}
          terms={terms}
          onToggle={onToggle}
        />
      </li>
    );
  };

  if (!grouped) {
    const moduleById = new Map(modules.map((m) => [m.id, m]));
    const shown = expanded.has(FLAT) ? exams : exams.slice(0, EXAMS_FLAT);
    return (
      <div className="grid gap-3">
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3" aria-label="Examens">
          {shown.flatMap((exam) => {
            const examModule = moduleById.get(exam.moduleId);
            return examModule ? [card(exam, examModule)] : [];
          })}
        </ul>
        <MoreButton hidden={exams.length - shown.length} onClick={() => expand(FLAT)} />
      </div>
    );
  }

  const groups = modules
    .map((module) => ({ module, exams: exams.filter((e) => e.moduleId === module.id) }))
    .filter((g) => g.exams.length > 0);

  return (
    <div className="grid gap-8">
      {groups.map(({ module, exams: moduleExams }) => {
        const shown = expanded.has(module.id) ? moduleExams : moduleExams.slice(0, EXAMS_PER_MODULE);
        const headingId = `exam-module-${module.id}`;
        return (
          <section key={module.id} aria-labelledby={headingId} className="grid gap-3 motion-safe:animate-rise-in">
            <h2 id={headingId} className="flex items-center gap-2 text-base font-semibold tracking-tight">
              <span className={cn("size-2.5 rounded-full", moduleDot(module.index))} aria-hidden="true" />
              {module.name}
              <span className="text-sm font-normal text-muted-foreground tabular-nums">· {plural(moduleExams.length, "examen")}</span>
            </h2>
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{shown.map((exam) => card(exam, module))}</ul>
            <MoreButton hidden={moduleExams.length - shown.length} onClick={() => expand(module.id)} />
          </section>
        );
      })}
    </div>
  );
}

function MoreButton({ hidden, onClick }: { hidden: number; onClick: () => void }) {
  if (hidden <= 0) return null;
  return (
    <Button variant="outline" className="justify-self-center rounded-full" onClick={onClick}>
      Voir les {hidden} autres
      <ChevronDown aria-hidden="true" />
    </Button>
  );
}

interface ExamNoMatchProps {
  suggestions: ExamRelaxSuggestion[];
  onRelax: (key: ExamRelaxKey) => void;
  onClearAll: () => void;
}

/** No exam matches: one-tap fixes (each removes one filter), or clear everything. */
export function ExamNoMatch({ suggestions, onRelax, onClearAll }: ExamNoMatchProps) {
  return (
    <Empty className="border border-dashed py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>Aucun examen ne correspond</EmptyTitle>
        <EmptyDescription>Retire un filtre ou change la recherche.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {suggestions.length > 0 && (
          <ul className="grid w-full max-w-xs gap-1.5">
            {suggestions.map((s) => (
              <li key={s.key}>
                <Button variant="secondary" size="sm" className="w-full justify-between rounded-lg" onClick={() => onRelax(s.key)}>
                  <span className="flex items-center gap-1.5">
                    <Wand2 className="text-primary" aria-hidden="true" />
                    {s.label}
                  </span>
                  <span className="text-muted-foreground tabular-nums">→ {plural(s.count, "examen")}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="ghost" size="sm" onClick={onClearAll}>
          Tout effacer
        </Button>
      </EmptyContent>
    </Empty>
  );
}
