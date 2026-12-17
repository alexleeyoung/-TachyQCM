import { Clock, EyeOff, Flag } from "lucide-react";
import type { ReactNode } from "react";

import { ProgressRing } from "@/components/subscription/ProgressRing";
import { masteryLevel, type MasteryLevel } from "@/lib/sessions/insights";
import { SCORE_HIDDEN_TEXT, formatDuration, scoreOf } from "@/lib/sessions/session-stats";
import { cn } from "@/lib/utils";
import type { HistorySession, StatsTotals } from "@/types/session-history";

export const SCORE_TEXT: Record<MasteryLevel, string> = { low: "text-wrong", medium: "text-qroc", high: "text-correct" };
const SCORE_RING: Record<MasteryLevel, string> = { low: "text-wrong", medium: "text-qroc", high: "text-correct" };

interface StatsTilesProps {
  session: HistorySession;
  totals: StatsTotals;
  scoreVisible: boolean;
}

/** Score · Progression · Temps · Marquées; an unfinished exam shows only its progress and time. */
export function StatsTiles({ session, totals, scoreVisible }: StatsTilesProps) {
  const score = scoreVisible ? scoreOf(totals.correct, totals.answered) : null;
  const progress = totals.total > 0 ? Math.round((totals.answered / totals.total) * 100) : 0;
  const average = totals.timedCount > 0 ? totals.timeSec / totals.timedCount : null;
  const limit = session.timing === "EXAM" && session.timeLimitMinutes ? session.timeLimitMinutes : null;

  return (
    <section aria-label="Résumé" className="grid gap-3">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {scoreVisible && (
          <Tile label="Score">
            {score === null ? (
              <p className="text-2xl font-semibold text-muted-foreground">—</p>
            ) : (
              <p className={cn("text-2xl font-semibold tabular-nums", SCORE_TEXT[masteryLevel(score)])}>{score} %</p>
            )}
            <p className="text-xs text-muted-foreground tabular-nums">
              {totals.correct} juste{totals.correct > 1 ? "s" : ""} · {totals.wrong} fausse{totals.wrong > 1 ? "s" : ""}
            </p>
          </Tile>
        )}
        <Tile label="Progression">
          <div className="flex items-center gap-3">
            <ProgressRing
              value={progress}
              label={`${progress} %`}
              srLabel={`${totals.answered} questions répondues sur ${totals.total}`}
              className="size-12"
              barClassName={score === null ? "text-primary" : SCORE_RING[masteryLevel(score)]}
              stroke={5}
            />
            <p className="text-lg font-semibold tabular-nums">
              {totals.answered}
              <span className="text-sm text-muted-foreground"> / {totals.total}</span>
            </p>
          </div>
        </Tile>
        <Tile label="Temps" icon={<Clock className="size-4" aria-hidden="true" />}>
          <p className="text-2xl font-semibold tabular-nums">
            {formatDuration(totals.timeSec)}
            {limit && <span className="text-sm font-normal text-muted-foreground"> / {formatDuration(limit * 60)}</span>}
          </p>
          <p className="text-xs text-muted-foreground">{average === null ? "Pas encore de temps mesuré" : `${formatDuration(average)} par question`}</p>
        </Tile>
        {scoreVisible && (
          <Tile label="Marquées" icon={<Flag className="size-4" aria-hidden="true" />}>
            <p className="text-2xl font-semibold tabular-nums">{totals.flagged}</p>
            <p className="text-xs text-muted-foreground">question{totals.flagged > 1 ? "s" : ""} à revoir</p>
          </Tile>
        )}
      </ul>
      {!scoreVisible && (
        <p className="flex items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground">
          <EyeOff className="size-4 shrink-0" aria-hidden="true" /> {SCORE_HIDDEN_TEXT}
        </p>
      )}
    </section>
  );
}

function Tile({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <li className="grid content-start gap-1.5 rounded-2xl border bg-card p-4 shadow-card">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {icon} {label}
      </p>
      {children}
    </li>
  );
}
