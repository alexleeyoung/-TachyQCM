import { CircleCheck, Flame, ListChecks, Target, type LucideIcon } from "lucide-react";

import { rateStyle } from "@/components/statistics/rate-style";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StatisticsSummary } from "@/types/statistics";

interface Tile {
  label: string;
  value: string;
  valueClass?: string;
  sub: string;
  icon: LucideIcon;
  chip: string;
}

const GRID = "grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4";

function tilesOf(s: StatisticsSummary): Tile[] {
  return [
    {
      label: "Questions répondues",
      value: s.answered.toLocaleString("fr-FR"),
      sub: `${s.correct.toLocaleString("fr-FR")} justes · ${(s.answered - s.correct).toLocaleString("fr-FR")} fausses`,
      icon: ListChecks,
      chip: "bg-qcm/10 text-qcm",
    },
    {
      label: "Taux de réussite",
      value: s.rate === null ? "–" : `${s.rate} %`,
      valueClass: rateStyle(s.rate).text,
      sub: "sur toutes tes réponses",
      icon: Target,
      chip: "bg-correct/10 text-correct",
    },
    {
      label: "Sessions terminées",
      value: String(s.completedSessions),
      sub: `${s.inProgressSessions} en cours`,
      icon: CircleCheck,
      chip: "bg-qcs/10 text-qcs",
    },
    {
      label: "Série",
      value: plural(s.streakDays, "jour"),
      sub: "d'affilée, toutes tes années",
      icon: Flame,
      chip: "bg-qroc/10 text-qroc",
    },
  ];
}

/** Résumé: the dashboard's four numbers with their sub-lines. */
export function StatisticsTiles({ summary }: { summary: StatisticsSummary }) {
  return (
    <section aria-label="Résumé">
      <ul className={GRID}>
        {tilesOf(summary).map((tile) => (
          <li key={tile.label}>
            <Card size="sm" className="h-full">
              <CardContent className="flex h-full flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">{tile.label}</span>
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tile.chip)}>
                    <tile.icon className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="grid gap-0.5">
                  <p className={cn("text-2xl font-bold tracking-tight tabular-nums sm:text-3xl", tile.valueClass)}>{tile.value}</p>
                  <p className="text-xs text-muted-foreground">{tile.sub}</p>
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StatisticsTilesSkeleton() {
  return (
    <div className={GRID} aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}
