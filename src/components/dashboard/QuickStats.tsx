import { CircleCheck, Flame, ListChecks, Target, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { DashboardStats } from "@/types/dashboard";

interface StatItem {
  label: string;
  value: string;
  icon: LucideIcon;
  chip: string;
}

const GRID = "grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4 xl:grid-cols-2";

function toItems(stats: DashboardStats): StatItem[] {
  return [
    { label: "Questions répondues", value: stats.answeredCount.toLocaleString("fr-FR"), icon: ListChecks, chip: "bg-qcm/10 text-qcm" },
    { label: "Taux de réussite global", value: stats.successRate === null ? "–" : `${stats.successRate} %`, icon: Target, chip: "bg-correct/10 text-correct" },
    { label: "Sessions terminées", value: String(stats.completedSessions), icon: CircleCheck, chip: "bg-qcs/10 text-qcs" },
    { label: "Série de jours", value: `${stats.streakDays} j`, icon: Flame, chip: "bg-qroc/10 text-qroc" },
  ];
}

export function QuickStats({ stats }: { stats: DashboardStats }) {
  return (
    <section aria-label="Statistiques rapides">
      <ul className={GRID}>
        {toItems(stats).map((item) => (
          <li key={item.label}>
            <Card
              size="sm"
              className="h-full transition-[translate,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-card-hover motion-reduce:hover:translate-y-0"
            >
              <CardContent className="flex h-full flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", item.chip)}>
                    <item.icon className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-3xl font-bold tracking-tight tabular-nums">{item.value}</p>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QuickStatsSkeleton() {
  return (
    <div className={GRID} aria-busy="true">
      <span className="sr-only">Chargement des statistiques…</span>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-28 rounded-2xl" />
      ))}
    </div>
  );
}
