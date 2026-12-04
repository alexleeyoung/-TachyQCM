"use client";

import { Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";

import { FacetChip } from "@/components/sessions/exam/FacetChip";
import {
  CONTENT_LABELS,
  EXAM_CONTENTS,
  FRESH_LABEL,
  type ExamFacets,
  type ExamFilterToggle,
  type ExamFilters,
} from "@/lib/sessions/exam-filters";
import { EXAM_STATUSES, EXAM_STATUS_LABELS, periodLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { SOURCE_KIND_LABELS, type SourceKind } from "@/lib/sessions/filters";

/** Year chips shown before "Plus". */
const YEARS_SHOWN = 8;

/** Values present in the year's catalog. */
export interface ExamFilterOptions {
  /** Newest first. */
  years: number[];
  periods: ExamPeriod[];
  sourceKinds: SourceKind[];
  /** At least one exam is "Nouveau": the chip shows. */
  hasNew: boolean;
}

export interface ExamFilterRowsProps {
  options: ExamFilterOptions;
  filters: ExamFilters;
  facets: ExamFacets;
  onToggle: (toggle: ExamFilterToggle) => void;
  /** The student's progress has arrived (Statut counts are unknown before). */
  progressReady: boolean;
}

/** Statut, Année, Période, Type d'examen, Contenu; shared by the inline bar and the mobile sheet. */
export function ExamFilterRows({ options, filters, facets, onToggle, progressReady }: ExamFilterRowsProps) {
  const [allYears, setAllYears] = useState(false);
  const hiddenYears = options.years.slice(YEARS_SHOWN);
  // A chosen year past the 8 newest keeps the row open
  const showAllYears = allYears || hiddenYears.some((y) => filters.years.includes(y));
  const years = showAllYears ? options.years : options.years.slice(0, YEARS_SHOWN);

  return (
    <div className="grid gap-3">
      <FilterRow label="Statut">
        {EXAM_STATUSES.map((status) => (
          <FacetChip
            key={status}
            pressed={filters.status.includes(status)}
            count={progressReady ? (facets.byStatus.get(status) ?? 0) : null}
            onClick={() => onToggle({ key: "status", value: status })}
          >
            {EXAM_STATUS_LABELS[status]}
          </FacetChip>
        ))}
        {options.hasNew && (
          <FacetChip
            pressed={filters.fresh.includes("NEW")}
            count={facets.byFresh.get("NEW") ?? 0}
            onClick={() => onToggle({ key: "fresh", value: "NEW" })}
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
            {FRESH_LABEL}
          </FacetChip>
        )}
      </FilterRow>
      <FilterRow label="Année">
        {years.map((year) => (
          <FacetChip
            key={year}
            pressed={filters.years.includes(year)}
            count={facets.byYear.get(year) ?? 0}
            onClick={() => onToggle({ key: "years", value: year })}
          >
            <span className="tabular-nums">{year}</span>
          </FacetChip>
        ))}
        {hiddenYears.length > 0 && !showAllYears && (
          <button
            type="button"
            onClick={() => setAllYears(true)}
            className="h-9 rounded-full px-3 text-sm font-medium text-primary outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Plus ({hiddenYears.length})
          </button>
        )}
      </FilterRow>
      <FilterRow label="Période">
        {options.periods.map((period) => (
          <FacetChip
            key={period}
            pressed={filters.periods.includes(period)}
            count={facets.byPeriod.get(period) ?? 0}
            onClick={() => onToggle({ key: "periods", value: period })}
          >
            {periodLabel(period)}
          </FacetChip>
        ))}
      </FilterRow>
      {/* Only useful when the year has both Externat and Résidanat exams */}
      {options.sourceKinds.length > 1 && (
        <FilterRow label="Type d'examen">
          {options.sourceKinds.map((kind) => (
            <FacetChip
              key={kind}
              pressed={filters.sourceKinds.includes(kind)}
              count={facets.bySource.get(kind) ?? 0}
              onClick={() => onToggle({ key: "sourceKinds", value: kind })}
            >
              {SOURCE_KIND_LABELS[kind]}
            </FacetChip>
          ))}
        </FilterRow>
      )}
      <FilterRow label="Contenu">
        {EXAM_CONTENTS.map((content) => (
          <FacetChip
            key={content}
            pressed={filters.content.includes(content)}
            count={facets.byContent.get(content) ?? 0}
            onClick={() => onToggle({ key: "content", value: content })}
          >
            {CONTENT_LABELS[content]}
          </FacetChip>
        ))}
      </FilterRow>
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 md:grid-cols-[5.5rem_minmax(0,1fr)] md:items-start md:gap-3">
      <p className="flex items-center text-sm font-medium md:h-9" aria-hidden="true">
        {label}
      </p>
      <div className="flex min-w-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}
