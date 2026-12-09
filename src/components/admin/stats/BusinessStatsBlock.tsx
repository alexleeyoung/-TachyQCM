import { BarList } from "@/components/admin/stats/BarList";
import { ChartCard } from "@/components/admin/stats/ChartCard";
import { ExpirationsCard } from "@/components/admin/stats/ExpirationsCard";
import { KpiCard } from "@/components/admin/stats/KpiCard";
import { DailyBars, LineChart } from "@/components/admin/stats/SeriesChart";
import {
  ACTIVE_STUDENT_DAYS,
  ACTIVITY_DAYS,
  STAT_RANGE_TEXT,
  dayLabel,
  dayLongLabel,
  formatStat,
  monthLongLabel,
  monthShortLabel,
} from "@/lib/admin/stats";
import type { BusinessStats } from "@/types/admin-stats";

const price = formatStat("price");
const count = formatStat("count");

/** KPI row, subscribers bars, revenue per month, answers per day and upcoming expirations. */
export function BusinessStatsBlock({ stats, scope }: { stats: BusinessStats; scope: "global" | "faculty" }) {
  const { kpis, range } = stats;
  const previous = range === "30d" ? "30 jours précédents" : "12 mois précédents";
  const months = stats.revenueByMonth.map((p) => ({ ...p, tick: monthShortLabel(p.key), label: monthLongLabel(p.key) }));
  const days = stats.answersByDay.map((p) => ({ ...p, tick: dayLabel(p.key), label: dayLongLabel(p.key) }));
  const answersTotal = stats.answersByDay.reduce((sum, p) => sum + p.value, 0);
  const barsTitle = scope === "global" ? "Abonnés actifs par faculté" : "Abonnés actifs par niveau";

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Abonnés actifs" kpi={kpis.activeSubscribers} format={count} previousLabel="Au début de la période" hint="aujourd'hui" />
        <KpiCard label="Nouveaux abonnés" kpi={kpis.newSubscribers} format={count} previousLabel={previous} hint={STAT_RANGE_TEXT[range]} />
        <KpiCard label="Revenus" kpi={kpis.revenue} format={price} previousLabel={previous} hint={STAT_RANGE_TEXT[range]} />
        <KpiCard label="Étudiants actifs" kpi={kpis.activeStudents} format={count} previousLabel={`${ACTIVE_STUDENT_DAYS} jours précédents`} hint={`${ACTIVE_STUDENT_DAYS} derniers jours`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={barsTitle}
          subtitle={scope === "global" ? "Un étudiant abonné dans deux facultés compte dans chacune." : "Un étudiant compte une fois par niveau où il est abonné."}
        >
          <BarList items={stats.bars} label={barsTitle} format={count} empty="Aucun abonné actif pour l'instant." />
        </ChartCard>
        <ChartCard
          title="Revenus par mois"
          subtitle="Reçus approuvés, 12 derniers mois, au prix payé."
          table={{ caption: "Revenus par mois", columns: ["Mois", "Revenus"], rows: months.map((m) => [m.label, price(m.value)]) }}
        >
          <LineChart points={months} label="Revenus par mois, 12 derniers mois" unit="price" />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Activité"
          subtitle={`Réponses par jour, ${ACTIVITY_DAYS} derniers jours · ${count(answersTotal)} au total`}
          table={{ caption: "Réponses par jour", columns: ["Jour", "Réponses"], rows: days.map((d) => [d.label, count(d.value)]) }}
        >
          <DailyBars points={days} label={`Réponses par jour, ${ACTIVITY_DAYS} derniers jours`} unit="count" />
        </ChartCard>
        <ExpirationsCard rows={stats.expirations} />
      </div>
    </div>
  );
}
