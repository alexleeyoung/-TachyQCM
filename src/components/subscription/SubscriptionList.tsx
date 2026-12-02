import { CalendarClock, CalendarPlus, Crown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatDate } from "@/lib/format";
import type { CoverageStatus } from "@/lib/subscriptions/renewal";
import type { SubscriptionYearRow } from "@/types/subscription";

const STATUS_BADGE: Record<CoverageStatus, { label: string; className: string }> = {
  active: { label: "Actif", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  expiring: { label: "Expire bientôt", className: "border-qroc/30 bg-qroc/10 text-qroc" },
  expired: { label: "Expiré", className: "border-border bg-muted text-muted-foreground" },
};

function elapsedPercent(row: SubscriptionYearRow, now: number): number {
  const start = new Date(row.periodStart).getTime();
  const end = new Date(row.periodEnd).getTime();
  if (end <= start) return 100;
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
}

export function SubscriptionList({ rows, now }: { rows: SubscriptionYearRow[]; now: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mes abonnements</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Tu n&apos;as pas encore d&apos;année active. Active un code ou choisis une année ci-dessous.
          </p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => {
              const badge = STATUS_BADGE[row.status];
              return (
                <li key={row.studyYearId} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {row.unlocksAllYears && <Crown className="size-4 text-amber-500" aria-hidden="true" />}
                    <p className="font-medium">{row.yearName}</p>
                    <Badge variant="outline" className={badge.className}>
                      {badge.label}
                    </Badge>
                    <span className="text-xs text-muted-foreground">· {row.sourceLabel}</span>
                    {row.status !== "expired" && (
                      <a
                        href={`#year-${row.slug}`}
                        className="ml-auto text-sm font-semibold text-primary underline-offset-4 hover:underline"
                      >
                        Renouveler
                      </a>
                    )}
                  </div>
                  {row.unlocksAllYears && (
                    <p className="text-xs text-muted-foreground">Donne accès à toutes les années (1ère à 6ème).</p>
                  )}
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarClock className="size-4" aria-hidden="true" />
                    {row.status === "expired"
                      ? `Expiré le ${formatDate(row.coverageEnd)}`
                      : `Jusqu'au ${formatDate(row.periodEnd)} · ${row.daysLeft} j restants`}
                  </p>
                  {row.renewed && (
                    <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
                      <CalendarPlus className="size-4" aria-hidden="true" />
                      Renouvelé jusqu&apos;au {formatDate(row.coverageEnd)}
                    </p>
                  )}
                  {row.status !== "expired" && (
                    <Progress value={elapsedPercent(row, now)} className="h-1.5" aria-label="Partie de l'année écoulée" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
