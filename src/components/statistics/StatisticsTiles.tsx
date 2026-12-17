import { CircleCheck, Eye, Flame, ListChecks, RotateCcw, Target, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { rateStyle } from "@/components/statistics/rate-style";
import { ProgressRing } from "@/components/subscription/ProgressRing";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { plural } from "@/lib/format";
import { coveragePercent, poolHref } from "@/lib/statistics";
import { cn } from "@/lib/utils";
import type { StatisticsSummary } from "@/types/statistics";

interface Tile {
  label: string;
  value: string;
  valueClass?: string;
  sub: string;
  icon: LucideIcon;
  chip: string;
  /** Shown left of the value (the coverage ring). */
  visual?: ReactNode;
  action?: { href: string; label: string; aria: string };
}

const GRID = "grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4";
const fr = (n: number) => n.toLocaleString("fr-FR");

function coverageTile(s: StatisticsSummary, yearSlug: string): Tile {
  const { seen, total } = s.coverage;
  const pct = coveragePercent(seen, total);
  return {
    label: "Couverture",
    value: pct === null ? "–" : `${pct} %`,
    sub: `${fr(seen)} / ${fr(total)} questions vues`,
    icon: Eye,
    chip: "bg-primary/10 text-primary",
    visual:
      pct === null ? undefined : (
        <ProgressRing value={pct} label="" srLabel={`${pct} % de la banque vue`} className="size-10" stroke={7} />
      ),
    action:
      seen < total
        ? { href: poolHref(yearSlug, "UNSEEN"), label: "Jamais vues", aria: "Créer une session avec les questions jamais vues" }
        : undefined,
  };
}

function tilesOf(s: StatisticsSummary, yearSlug: string): Tile[] {
  return [
    {
      label: "Questions répondues",
      value: fr(s.answered),
      sub: `${fr(s.correct)} justes · ${fr(s.answered - s.correct)} fausses`,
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
    coverageTile(s, yearSlug),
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

function TileCard({ tile }: { tile: Tile }) {
  return (
    <Card size="sm" className="h-full">
      <CardContent className="flex h-full flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{tile.label}</span>
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tile.chip)}>
            <tile.icon className="size-4" aria-hidden="true" />
          </span>
        </div>
        <div className="grid gap-0.5">
          <div className="flex items-center gap-2">
            {tile.visual}
            <p className={cn("text-2xl font-bold tracking-tight tabular-nums sm:text-3xl", tile.valueClass)}>{tile.value}</p>
          </div>
          <p className="text-xs text-muted-foreground">{tile.sub}</p>
        </div>
        {tile.action && (
          <Button variant="outline" size="sm" asChild className="w-full rounded-xl sm:w-auto sm:justify-self-start">
            <FacultyLink href={tile.action.href} aria-label={tile.action.aria}>
              <LinkPendingLabel>{tile.action.label}</LinkPendingLabel>
            </FacultyLink>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** "À revoir": the year's "Mes erreurs", or a quiet cell when there is none. */
function MistakesTile({ wrong, yearSlug }: { wrong: number; yearSlug: string }) {
  if (wrong === 0) {
    return (
      <Card size="sm" className="h-full border-dashed shadow-none">
        <CardContent className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">
          Aucune erreur à revoir 🎉
        </CardContent>
      </Card>
    );
  }
  return (
    <TileCard
      tile={{
        label: "À revoir",
        value: fr(wrong),
        valueClass: "text-danger",
        sub: wrong === 1 ? "question ratée la dernière fois" : "questions ratées la dernière fois",
        icon: RotateCcw,
        chip: "bg-danger-soft text-danger",
        action: { href: poolHref(yearSlug, "MISTAKES"), label: "Revoir mes erreurs", aria: `Revoir mes ${wrong} erreurs` },
      }}
    />
  );
}

/** Résumé: answers, rate, coverage, sessions, streak and "À revoir" (2 × 3 on phones, 3 × 2 from 1024px). */
export function StatisticsTiles({ summary, yearSlug }: { summary: StatisticsSummary; yearSlug: string }) {
  return (
    <section aria-label="Résumé">
      <ul className={GRID}>
        {tilesOf(summary, yearSlug).map((tile) => (
          <li key={tile.label}>
            <TileCard tile={tile} />
          </li>
        ))}
        <li>
          <MistakesTile wrong={summary.coverage.wrong} yearSlug={yearSlug} />
        </li>
      </ul>
    </section>
  );
}

export function StatisticsTilesSkeleton() {
  return (
    <div className={GRID} aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}
