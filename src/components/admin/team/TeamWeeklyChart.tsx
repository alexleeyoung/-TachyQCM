"use client";

import { useState } from "react";

import { ChartCard } from "@/components/admin/stats/ChartCard";
import { DailyBars } from "@/components/admin/stats/SeriesChart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dayLabel, dayLongLabel } from "@/lib/admin/stats";
import { TEAM_WEEKS } from "@/lib/admin/team";
import type { TeamMemberStats } from "@/types/admin-team";

const ALL = "all";

/** T4: questions typed per week over 8 weeks, the whole team or one sub admin (part 14's bars). */
export function TeamWeeklyChart({ members, weeks }: { members: TeamMemberStats[]; weeks: string[] }) {
  const [who, setWho] = useState(ALL);
  const member = members.find((m) => m.id === who);
  const values = weeks.map((_, i) => (member ? member.weekly[i] : members.reduce((s, m) => s + m.weekly[i], 0)));
  const points = weeks.map((week, i) => ({ key: week, value: values[i], tick: dayLabel(week), label: `semaine du ${dayLongLabel(week)}` }));
  const subject = member ? member.name : "l'équipe";

  return (
    <ChartCard
      title="Questions saisies par semaine"
      subtitle={`${TEAM_WEEKS} dernières semaines, du lundi au dimanche · ${subject}`}
      action={
        members.length > 1 && (
          <Select value={who} onValueChange={setWho}>
            <SelectTrigger className="h-8 w-40" aria-label="Sous-admin du graphique">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Toute l&apos;équipe</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      }
      table={{
        caption: `Questions saisies par semaine, ${subject}`,
        columns: ["Semaine", "Questions"],
        rows: points.map((p) => [p.label, String(p.value)]),
      }}
    >
      <DailyBars points={points} label={`Questions saisies par semaine, ${subject}`} unit="count" />
    </ChartCard>
  );
}
