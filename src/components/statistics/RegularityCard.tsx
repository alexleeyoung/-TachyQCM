import { CalendarDays } from "lucide-react";

import { ChartCard } from "@/components/admin/stats/ChartCard";
import { DailyBars } from "@/components/admin/stats/SeriesChart";
import { CreateSessionMenu } from "@/components/sessions/CreateSessionMenu";
import { Skeleton } from "@/components/ui/skeleton";
import { dayLabel } from "@/lib/admin/stats";
import { plural } from "@/lib/format";
import { ACTIVITY_WINDOW_DAYS, activityDayLabel, activityValueText, formatSeconds } from "@/lib/statistics";
import type { Activity } from "@/types/statistics";

const fr = (n: number) => n.toLocaleString("fr-FR");

interface Figure {
  label: string;
  value: string;
  detail: string;
}

function figuresOf(a: Activity): Figure[] {
  const figures: Figure[] = [
    {
      label: "Série",
      value: plural(a.streak, "jour"),
      detail: a.record > a.streak ? `Record : ${plural(a.record, "jour")} · toutes tes années` : "toutes tes années",
    },
    {
      label: "Cette semaine",
      value: `${a.week.activeDays} jour${a.week.activeDays > 1 ? "s" : ""} actif${a.week.activeDays > 1 ? "s" : ""}`,
      detail: `${fr(a.week.answered)} réponse${a.week.answered > 1 ? "s" : ""} depuis lundi`,
    },
  ];
  if (a.averageSeconds !== null) {
    figures.push({ label: "Temps moyen", value: formatSeconds(a.averageSeconds), detail: "par question, 30 derniers jours" });
  }
  return figures;
}

/** "Régularité": answers per day over 30 days, the streak, this week and the average time. */
export function RegularityCard({ activity, yearSlug }: { activity: Activity; yearSlug: string }) {
  if (activity.answered === 0) {
    return (
      <section aria-labelledby="stats-regularity" className="grid justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-8 text-center">
        <CalendarDays className="size-6 text-muted-foreground" aria-hidden="true" />
        <h2 id="stats-regularity" className="font-semibold">
          Aucune réponse ces {ACTIVITY_WINDOW_DAYS} derniers jours
        </h2>
        <p className="text-sm text-muted-foreground">
          Série : {plural(activity.streak, "jour")} (toutes tes années)
          {activity.record > activity.streak && ` · Record : ${plural(activity.record, "jour")}`}
        </p>
        <CreateSessionMenu yearSlug={yearSlug} />
      </section>
    );
  }

  const points = activity.days.map((d) => ({
    key: d.day,
    value: d.answered,
    tick: dayLabel(d.day),
    label: activityDayLabel(d.day),
    valueText: activityValueText(d),
  }));

  return (
    <ChartCard
      heading="h2"
      title="Régularité"
      subtitle={`Réponses par jour, ${ACTIVITY_WINDOW_DAYS} derniers jours · ${fr(activity.answered)} au total`}
      table={{ caption: "Réponses par jour", columns: ["Jour", "Réponses"], rows: points.map((p) => [p.label, p.valueText]) }}
    >
      <DailyBars points={points} label={`Réponses par jour, ${ACTIVITY_WINDOW_DAYS} derniers jours`} unit="count" />
      <dl className="grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-3">
        {figuresOf(activity).map((f) => (
          <div key={f.label} className="grid min-w-0 gap-0.5">
            <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{f.value}</dd>
            <dd className="text-xs text-muted-foreground">{f.detail}</dd>
          </div>
        ))}
      </dl>
    </ChartCard>
  );
}

export function RegularityCardSkeleton() {
  return (
    <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:p-5" aria-hidden="true">
      <Skeleton className="h-5 w-28" />
      <Skeleton className="h-50 w-full" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    </div>
  );
}
