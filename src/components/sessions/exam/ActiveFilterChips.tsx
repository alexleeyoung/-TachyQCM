"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CONTENT_LABELS, FRESH_LABEL, type ExamFilterToggle, type ExamFilters } from "@/lib/sessions/exam-filters";
import { EXAM_STATUS_LABELS, periodLabel } from "@/lib/sessions/exams";
import { SOURCE_KIND_LABELS } from "@/lib/sessions/filters";

interface ActiveFilterChipsProps {
  /** Exams matching everything. */
  shown: number;
  /** Exams in the year's catalog. */
  total: number;
  filters: ExamFilters;
  /** Debounced search text. */
  query: string;
  moduleNames: Map<string, string>;
  onToggle: (toggle: ExamFilterToggle) => void;
  onClearQuery: () => void;
  onClearAll: () => void;
}

interface ActiveChip {
  id: string;
  label: string;
  onRemove: () => void;
}

/** "12 examens sur 36", then each active filter as a removable chip, then "Tout effacer". */
export function ActiveFilterChips({ shown, total, filters, query, moduleNames, onToggle, onClearQuery, onClearAll }: ActiveFilterChipsProps) {
  const search = query.trim();
  const chips: ActiveChip[] = [
    ...(search ? [{ id: "q", label: `« ${search} »`, onRemove: onClearQuery }] : []),
    ...filters.status.map((value) => ({
      id: `st-${value}`,
      label: EXAM_STATUS_LABELS[value],
      onRemove: () => onToggle({ key: "status", value }),
    })),
    ...filters.fresh.map((value) => ({ id: "new", label: FRESH_LABEL, onRemove: () => onToggle({ key: "fresh", value }) })),
    ...filters.moduleIds.map((value) => ({
      id: `m-${value}`,
      label: moduleNames.get(value) ?? value,
      onRemove: () => onToggle({ key: "moduleIds", value }),
    })),
    ...filters.years.map((value) => ({ id: `y-${value}`, label: String(value), onRemove: () => onToggle({ key: "years", value }) })),
    ...filters.periods.map((value) => ({ id: `p-${value}`, label: periodLabel(value), onRemove: () => onToggle({ key: "periods", value }) })),
    ...filters.sourceKinds.map((value) => ({
      id: `s-${value}`,
      label: SOURCE_KIND_LABELS[value],
      onRemove: () => onToggle({ key: "sourceKinds", value }),
    })),
    ...filters.content.map((value) => ({ id: `c-${value}`, label: CONTENT_LABELS[value], onRemove: () => onToggle({ key: "content", value }) })),
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/60 pt-3">
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        <span className="font-semibold text-foreground">{shown}</span> {shown > 1 ? "examens" : "examen"} sur {total}
      </p>
      {chips.length > 0 && (
        <>
          <ul className="flex min-w-0 flex-wrap gap-1.5" aria-label="Filtres actifs">
            {chips.map((chip) => (
              <li key={chip.id} className="min-w-0">
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Retirer le filtre ${chip.label}`}
                  className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-secondary pr-1.5 pl-2.5 text-xs font-medium outline-none hover:bg-secondary/70 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="truncate">{chip.label}</span>
                  <X className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <Button variant="ghost" size="sm" className="h-7 text-muted-foreground hover:text-destructive" onClick={onClearAll}>
            Tout effacer
          </Button>
        </>
      )}
    </div>
  );
}
