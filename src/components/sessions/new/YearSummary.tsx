"use client";

import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/use-media-query";
import { plural } from "@/lib/format";
import type { YearRangeSummary } from "@/lib/sessions/filters";
import { cn } from "@/lib/utils";

interface YearSummaryProps {
  summary: YearRangeSummary;
  counts: Map<number, number>;
  from: number | null;
  to: number | null;
  /** Keeps only this year. */
  onPick: (year: number) => void;
  /** Clears Depuis and Jusqu'à. */
  onClear: () => void;
}

/** "2010 → 2024 · 15 ans · 842 questions" and a "Voir par année" list (popover, sheet on phones). */
export function YearSummary({ summary, counts, from, to, onPick, onClear }: YearSummaryProps) {
  const [open, setOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 768px)");
  const ranged = from !== null || to !== null;

  const pick = (year: number) => {
    onPick(year);
    setOpen(false);
  };
  const clear = () => {
    onClear();
    setOpen(false);
  };

  const trigger = (
    <button
      type="button"
      disabled={summary.years.length === 0}
      onClick={desktop ? undefined : () => setOpen(true)}
      className="inline-flex items-center gap-0.5 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
    >
      Voir par année
      <ChevronDown className={cn("size-3.5 transition-transform duration-150", open && "rotate-180")} aria-hidden="true" />
    </button>
  );
  const list = <YearList years={summary.years} counts={counts} from={from} to={to} onPick={pick} />;
  const clearButton = ranged && (
    <Button variant="ghost" size="sm" onClick={clear}>
      Toutes les années
    </Button>
  );

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
      <span>
        <span className="font-medium text-foreground">{summary.label}</span> · {plural(summary.questions, "question")}
      </span>
      <span aria-hidden="true" className="hidden sm:inline">
        ·
      </span>
      {desktop ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent align="start" className="w-[min(18rem,calc(100vw-2rem))] gap-0 p-0">
            <div className="max-h-[min(20rem,60dvh)] overflow-y-auto p-1.5">{list}</div>
            {clearButton && <div className="flex justify-end border-t p-2">{clearButton}</div>}
          </PopoverContent>
        </Popover>
      ) : (
        <>
          {trigger}
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerContent>
              <DrawerHeader className="pb-2 text-left">
                <DrawerTitle>Questions par année</DrawerTitle>
                <DrawerDescription>Touche une année pour ne garder qu&apos;elle.</DrawerDescription>
              </DrawerHeader>
              <div className="max-h-[60dvh] overflow-y-auto px-2">{list}</div>
              {clearButton && (
                <DrawerFooter className="border-t pb-[calc(1rem+env(safe-area-inset-bottom))]">{clearButton}</DrawerFooter>
              )}
            </DrawerContent>
          </Drawer>
        </>
      )}
    </div>
  );
}

interface YearListProps {
  years: number[];
  counts: Map<number, number>;
  from: number | null;
  to: number | null;
  onPick: (year: number) => void;
}

function YearList({ years, counts, from, to, onPick }: YearListProps) {
  return (
    <ul className="grid gap-0.5" aria-label="Questions par année d'examen">
      {years.map((year) => {
        const count = counts.get(year) ?? 0;
        const only = from === year && to === year;
        return (
          <li key={year}>
            <button
              type="button"
              aria-pressed={only}
              aria-label={`Seulement ${year} · ${plural(count, "question")}`}
              onClick={() => onPick(year)}
              className={cn(
                "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm tabular-nums transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9",
                only && "bg-primary/10 text-primary hover:bg-primary/15",
                count === 0 && !only && "opacity-50 hover:opacity-80",
              )}
            >
              <span className="font-medium">{year}</span>
              <span className={cn("flex-1 text-right", only ? "text-primary/80" : "text-muted-foreground")}>
                {plural(count, "question")}
              </span>
              <Check className={cn("size-4 shrink-0", !only && "invisible")} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
