"use client";

import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { groupYearsByDecade, yearsSummary } from "@/lib/sessions/exam-filters";
import { cn } from "@/lib/utils";

interface ExamYearPickerProps {
  /** Years of the catalog, any order. */
  years: number[];
  chosen: number[];
  /** Exams each year would show under the other filters. */
  counts: Map<number, number>;
  onToggle: (year: number) => void;
  onClear: () => void;
}

/** "Année" filter on one line: a button opening a grid of years grouped by decade. */
export function ExamYearPicker({ years, chosen, counts, onToggle, onClear }: ExamYearPickerProps) {
  const [open, setOpen] = useState(false);
  const decades = groupYearsByDecade(years);
  const active = chosen.length > 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Années d'examen : ${yearsSummary(chosen, chosen.length)}`}
          className={cn(
            "inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
            active && "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15",
          )}
        >
          <span className="truncate tabular-nums">{yearsSummary(chosen)}</span>
          <ChevronDown
            className={cn("size-4 shrink-0 transition-transform duration-150", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="max-h-[min(22rem,60dvh)] overflow-y-auto p-3">
          <div className="grid gap-3">
            {decades.map((group) => (
              <div key={group.decade} role="group" aria-label={group.label} className="grid gap-1.5">
                <p className="text-xs font-medium text-muted-foreground" aria-hidden="true">
                  {group.label}
                </p>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {group.years.map((year) => (
                    <YearCell
                      key={year}
                      year={year}
                      count={counts.get(year) ?? 0}
                      pressed={chosen.includes(year)}
                      onClick={() => onToggle(year)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t p-2">
          <Button variant="ghost" size="sm" disabled={!active} onClick={onClear}>
            Effacer
          </Button>
          <Button size="sm" onClick={() => setOpen(false)}>
            Terminé
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface YearCellProps {
  year: number;
  count: number;
  pressed: boolean;
  onClick: () => void;
}

function YearCell({ year, count, pressed, onClick }: YearCellProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "relative flex h-11 flex-col items-center justify-center rounded-lg border bg-card text-sm font-medium tabular-nums transition-[color,background-color,border-color,opacity] duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        pressed && "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15",
        count === 0 && !pressed && "opacity-50 hover:opacity-80",
      )}
    >
      {pressed && (
        <Check className="absolute top-1 right-1 size-3" strokeWidth={3} aria-hidden="true" />
      )}
      <span className="leading-none">{year}</span>
      <span className={cn("text-[0.6875rem] leading-tight", pressed ? "text-primary/80" : "text-muted-foreground")}>
        {count}
        <span className="sr-only"> examens</span>
      </span>
    </button>
  );
}
