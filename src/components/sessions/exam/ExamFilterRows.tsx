"use client";

import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { ExamYearPicker } from "@/components/sessions/exam/ExamYearPicker";
import { FacetChip } from "@/components/sessions/exam/FacetChip";
import { SamePeriodMenu } from "@/components/sessions/exam/SamePeriodMenu";
import { FRESH_LABEL, type ExamFacets, type ExamFilterToggle, type ExamFilters } from "@/lib/sessions/exam-filters";
import { EXAM_STATUSES, EXAM_STATUS_LABELS, periodLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { SOURCE_KIND_LABELS, type SourceKind } from "@/lib/sessions/filters";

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
  /** "Effacer" in the year picker. */
  onClearYears: () => void;
  /** "Mêmes périodes": fills the selection with one period of every year. */
  onSamePeriod: (period: ExamPeriod) => void;
  /** The student's progress has arrived (Statut counts are unknown before). */
  progressReady: boolean;
}

/** Statut, Année, Période, Type d'examen, Contenu; shared by the inline bar and the mobile sheet. */
export function ExamFilterRows({ options, filters, facets, onToggle, onClearYears, onSamePeriod, progressReady }: ExamFilterRowsProps) {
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
        <ExamYearPicker
          years={options.years}
          chosen={filters.years}
          counts={facets.byYear}
          onToggle={(year) => onToggle({ key: "years", value: year })}
          onClear={onClearYears}
        />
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
        <SamePeriodMenu periods={options.periods} onPick={onSamePeriod} />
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
