import { TrendingDown, TrendingUp } from "lucide-react";

import { LineChart } from "@/components/admin/stats/SeriesChart";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Badge } from "@/components/ui/badge";
import { formatDayMonth } from "@/lib/format";
import { historyPath } from "@/lib/sessions/history";
import { progressText } from "@/lib/sessions/session-stats";
import { cn } from "@/lib/utils";
import type { AttemptProgress, AttemptRow, HistoryMode } from "@/types/session-history";

interface AttemptsCardProps {
  attempts: AttemptRow[];
  progress: AttemptProgress | null;
  mode: HistoryMode;
}

/** Every attempt of the retry chain, a score line from 3 attempts, and the progress since the previous one. */
export function AttemptsCard({ attempts, progress, mode }: AttemptsCardProps) {
  const scored = attempts.filter((a) => a.score !== null);
  return (
    <section aria-label="Tentatives" className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <h2 className="font-semibold">Tentatives</h2>

      {progress && (
        <p
          className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-2 text-sm",
            progress.delta > 0 ? "bg-success-soft text-success" : progress.delta < 0 ? "bg-danger-soft text-danger" : "bg-muted",
          )}
        >
          {progress.delta >= 0 ? <TrendingUp className="size-4 shrink-0" aria-hidden="true" /> : <TrendingDown className="size-4 shrink-0" aria-hidden="true" />}
          <span>
            <span className="font-semibold">Progrès : {progressText(progress)}</span> sur les {progress.shared} questions faites dans les deux tentatives
          </span>
        </p>
      )}

      {scored.length >= 3 && (
        <LineChart
          label="Score de chaque tentative"
          unit="percent"
          points={scored.map((a) => ({
            key: a.id,
            value: a.score ?? 0,
            tick: `${attempts.indexOf(a) + 1}`,
            label: `Tentative ${attempts.indexOf(a) + 1} · ${formatDayMonth(a.createdAt)}`,
          }))}
        />
      )}

      <ol className="grid gap-2">
        {attempts.map((a, i) => (
          <li key={a.id}>
            <FacultyLink
              href={`${historyPath(mode)}/${a.id}`}
              aria-current={a.current ? "page" : undefined}
              className={cn(
                "flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors hover:bg-muted/50",
                a.current && "border-primary/40 bg-accent-soft",
              )}
            >
              <span className="w-6 shrink-0 font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
              <span className="grid min-w-0 flex-1">
                <span className="truncate font-medium">{a.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDayMonth(a.createdAt)} · {a.answered}/{a.questionsCount}
                </span>
              </span>
              {a.current && <Badge variant="secondary">Celle-ci</Badge>}
              <span className="w-12 shrink-0 text-right font-semibold tabular-nums">{a.score === null ? "—" : `${a.score} %`}</span>
            </FacultyLink>
          </li>
        ))}
      </ol>
    </section>
  );
}
