"use client";

import { Check, Hourglass, X } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  caseInfoByPosition,
  cellLabel,
  cellState,
  filterCounts,
  matchesFilter,
  type CaseInfo,
  type CellState,
  type MapFilter,
} from "@/lib/sessions/map";
import { estimateRemainingMinutes, formatMinutes } from "@/lib/sessions/time";
import { cn } from "@/lib/utils";
import type { MapEntry } from "@/types/player";

const FILTER_LABELS: Record<MapFilter, string> = {
  ALL: "Toutes",
  UNANSWERED: "Non rép.",
  FLAGGED: "Signalées",
  WRONG: "Erreurs",
};

const CELL: Record<CellState, string> = {
  correct: "border-correct/40 bg-correct/12 text-correct",
  wrong: "border-wrong/40 bg-wrong/10 text-wrong",
  pending: "border-border bg-muted text-foreground",
  answered: "border-border bg-muted text-foreground",
  unanswered: "border-border bg-card text-muted-foreground",
};

interface QuestionMapProps {
  entries: MapEntry[];
  current: number;
  filter: MapFilter;
  /** Exam not finished: no "Erreurs" filter, no correctness. */
  hideResults: boolean;
  avgSeconds: number | null;
  columns: 6 | 8;
  onFilter: (filter: MapFilter) => void;
  onJump: (position: number) => void;
}

function CellIcon({ state }: { state: CellState }) {
  if (state === "correct") return <Check className="size-3.5" aria-hidden="true" />;
  if (state === "wrong") return <X className="size-3.5" aria-hidden="true" />;
  if (state === "pending") return <Hourglass className="size-3" aria-hidden="true" />;
  return null;
}

/** Numbered cells: state, flag mark, clinical cases grouped; filters, legend and time left. */
export function QuestionMap(props: QuestionMapProps) {
  const { entries, current, filter, hideResults, avgSeconds, columns } = props;
  const counts = filterCounts(entries);
  const cases = caseInfoByPosition(entries);
  const filters: MapFilter[] = hideResults ? ["ALL", "UNANSWERED", "FLAGGED"] : ["ALL", "UNANSWERED", "FLAGGED", "WRONG"];
  const visible = entries.filter((e) => matchesFilter(e, filter));
  const remaining = estimateRemainingMinutes(entries, avgSeconds);

  return (
    <div className="grid gap-4">
      <ToggleGroup
        type="single"
        value={filter}
        onValueChange={(v) => v && props.onFilter(v as MapFilter)}
        aria-label="Filtrer les questions"
        className="w-full flex-wrap justify-start gap-1"
      >
        {filters.map((f) => (
          <ToggleGroupItem
            key={f}
            value={f}
            className="h-7 rounded-full border px-2.5 text-xs data-[state=on]:border-primary/50 data-[state=on]:bg-primary/8"
          >
            {FILTER_LABELS[f]} <span className="text-muted-foreground tabular-nums">{counts[f]}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <ScrollArea className="max-h-[min(22rem,50dvh)] pr-2">
        {visible.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Aucune question ici.</p>
        ) : (
          <ol className={cn("grid gap-2 p-0.5", columns === 6 ? "grid-cols-6" : "grid-cols-6 sm:grid-cols-8")}>
            {visible.map((e) => (
              <li key={e.position}>
                <Cell entry={e} current={e.position === current} caseInfo={cases.get(e.position) ?? null} onJump={props.onJump} />
              </li>
            ))}
          </ol>
        )}
      </ScrollArea>

      <Legend hideResults={hideResults} />

      {remaining > 0 && (
        <p className="flex items-center justify-between border-t pt-3 text-sm text-muted-foreground">
          Temps estimé restant <span className="font-semibold text-foreground tabular-nums">~ {formatMinutes(remaining)}</span>
        </p>
      )}
    </div>
  );
}

function Cell({ entry, current, caseInfo, onJump }: { entry: MapEntry; current: boolean; caseInfo: CaseInfo | null; onJump: (p: number) => void }) {
  const state = cellState(entry);
  const button = (
    <button
      type="button"
      onClick={() => onJump(entry.position)}
      aria-label={cellLabel(entry, current) + (caseInfo ? `, cas clinique ${caseInfo.caseNumber}` : "")}
      aria-current={current ? "step" : undefined}
      className={cn(
        "relative flex aspect-square w-full items-center justify-center gap-0.5 rounded-lg border text-sm font-medium tabular-nums transition-colors outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
        CELL[state],
        current && "border-primary bg-primary text-primary-foreground hover:border-primary",
        // Clinical case: pink bar on top, joined across the case's cells
        caseInfo && "before:absolute before:inset-x-0 before:-top-1 before:h-0.5 before:bg-cas-clinique",
        caseInfo?.first && "before:left-1 before:rounded-l-full",
        caseInfo?.last && "before:right-1 before:rounded-r-full",
      )}
    >
      {state === "correct" || state === "wrong" ? <CellIcon state={state} /> : entry.position}
      {state === "pending" && !current && <CellIcon state={state} />}
      {entry.flagged && (
        <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-qroc ring-2 ring-card" aria-hidden="true" />
      )}
    </button>
  );
  if (!caseInfo) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>
        Cas clinique {caseInfo.caseNumber} · question {caseInfo.index}/{caseInfo.total}
      </TooltipContent>
    </Tooltip>
  );
}

function Legend({ hideResults }: { hideResults: boolean }) {
  const items = [
    { dot: "bg-primary", label: "Actuelle" },
    ...(hideResults
      ? [{ dot: "bg-muted-foreground/40", label: "Répondue" }]
      : [
          { dot: "bg-correct", label: "Juste" },
          { dot: "bg-wrong", label: "Fausse" },
        ]),
    { dot: "border bg-card", label: "Non répondue" },
    { dot: "bg-qroc", label: "Signalée" },
    { dot: "bg-cas-clinique", label: "Cas clinique" },
  ];
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-full", i.dot)} aria-hidden="true" />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
