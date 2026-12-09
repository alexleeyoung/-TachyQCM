import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { kpiChange } from "@/lib/admin/stats";
import { cn } from "@/lib/utils";
import type { Kpi } from "@/types/admin-stats";

interface KpiCardProps {
  label: string;
  kpi: Kpi;
  format: (value: number) => string;
  /** What the previous value is: "il y a 30 jours", "30 jours précédents". */
  previousLabel: string;
  /** Under the value: "30 derniers jours", "7 derniers jours". */
  hint?: string;
}

const DIRECTION = {
  up: { icon: ArrowUpRight, word: "en hausse", tone: "text-emerald-700 dark:text-emerald-400" },
  down: { icon: ArrowDownRight, word: "en baisse", tone: "text-red-700 dark:text-red-400" },
  flat: { icon: Minus, word: "stable", tone: "text-muted-foreground" },
} as const;

/** One key number with its change vs the previous period (exact previous value in a tooltip). */
export function KpiCard({ label, kpi, format, previousLabel, hint }: KpiCardProps) {
  const change = kpiChange(kpi);
  const meta = change ? DIRECTION[change.direction] : null;

  return (
    <Card className="gap-1 px-4 py-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tracking-tight">{format(kpi.current)}</p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
        {change && meta ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={cn("inline-flex items-center gap-0.5 rounded font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", meta.tone)}
                aria-label={`${meta.word} : ${change.text}, ${previousLabel} ${format(kpi.previous)}`}
              >
                <meta.icon className="size-3.5" aria-hidden="true" />
                {change.text}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {previousLabel} : {format(kpi.previous)}
            </TooltipContent>
          </Tooltip>
        ) : (
          <span className="text-muted-foreground">Rien à comparer</span>
        )}
        {hint && <span className="text-muted-foreground">· {hint}</span>}
      </div>
    </Card>
  );
}
