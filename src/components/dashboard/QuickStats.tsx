import { CircleCheck, Flame, ListChecks, Target, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { DashboardStats } from "@/types/dashboard";

interface StatItem {
  label: string;
  value: string;
  icon: LucideIcon;
  accent: string;
}

const GRID = "grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-2";

function toItems(stats: DashboardStats): StatItem[] {
  return [
    { label: "Questions répondues", value: stats.answeredCount.toLocaleString("fr-FR"), icon: ListChecks, accent: "text-qcm" },
    { label: "Taux de réussite global", value: stats.successRate === null ? "–" : `${stats.successRate} %`, icon: Target, accent: "text-correct" },
    { label: "Sessions terminées", value: String(stats.completedSessions), icon: CircleCheck, accent: "text-qcs" },
    { label: "Série de jours", value: `${stats.streakDays} j`, icon: Flame, accent: "text-qroc" },
  ];
}

export function QuickStats({ stats }: { stats: DashboardStats }) {
  return (
    <section aria-label="Statistiques rapides">
      <ul className={GRID}>
        {toItems(stats).map((item) => (
          <li key={item.label}>
            <Card size="sm" className="h-full">
              <CardContent className="flex h-full flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{item.label}</span>
                  <item.icon className={cn("size-4 shrink-0", item.accent)} aria-hidden="true" />
                </div>
                <p className="text-2xl font-semibold tabular-nums">{item.value}</p>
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
    <div className={GRID}>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
