"use client";

import { ChevronDown, Repeat } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { periodLabel, type ExamPeriod } from "@/lib/sessions/exams";

interface SamePeriodMenuProps {
  /** Periods present in the catalog. */
  periods: ExamPeriod[];
  /** Fills "Mes examens" with every year of this period. */
  onPick: (period: ExamPeriod) => void;
}

/** End of the Période row: "Mêmes périodes ▾" puts one period of every year in the selection. */
export function SamePeriodMenu({ periods, onPick }: SamePeriodMenuProps) {
  if (periods.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap text-primary outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Repeat className="size-4" aria-hidden="true" />
          Mêmes périodes
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Ajouter toutes les années d&apos;une période
        </DropdownMenuLabel>
        {periods.map((period) => (
          <DropdownMenuItem key={period} onSelect={() => onPick(period)}>
            Toutes les {periodLabel(period)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
