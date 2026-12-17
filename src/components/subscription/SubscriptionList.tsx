import { CalendarX, CircleCheck, CircleX, CreditCard, Crown, Gift, KeyRound, Receipt, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";

import { ProgressRing } from "@/components/subscription/ProgressRing";
import { TrialCountdown } from "@/components/trial/TrialCountdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { deName } from "@/lib/faculty/labels";
import { formatDate } from "@/lib/format";
import type { CoverageStatus } from "@/lib/subscriptions/renewal";
import { cn } from "@/lib/utils";
import type { SubscriptionYearRow } from "@/types/subscription";

const STATUS: Record<CoverageStatus, { label: string; icon: typeof CircleCheck; badge: string; ring: string }> = {
  active: {
    label: "Actif",
    icon: CircleCheck,
    badge: "border-success/30 bg-success-soft text-success",
    ring: "text-success",
  },
  expiring: {
    label: "Expire bientôt",
    icon: TriangleAlert,
    badge: "border-warning/30 bg-warning-soft text-warning",
    ring: "text-warning",
  },
  expired: { label: "Expiré", icon: CircleX, badge: "border-border bg-muted text-muted-foreground", ring: "text-muted-foreground" },
};

const SOURCE_ICONS: Record<string, typeof KeyRound> = {
  "Essai gratuit": Sparkles,
  Code: KeyRound,
  Reçu: Receipt,
  Offert: Gift,
  "Paiement en ligne": CreditCard,
};

const DAY_MS = 86_400_000;

function percentLeft(row: SubscriptionYearRow, now: number): number {
  const start = new Date(row.periodStart).getTime();
  const end = new Date(row.periodEnd).getTime();
  if (end <= start || now >= end) return 0;
  return ((end - now) / (end - start)) * 100;
}

/** Share of the whole coverage taken by the current period (rest = renewal), for the timeline. */
function currentShare(row: SubscriptionYearRow, now: number): number {
  const end = new Date(row.periodEnd).getTime();
  const coverageEnd = new Date(row.coverageEnd).getTime();
  const total = coverageEnd - now;
  return total <= 0 ? 100 : Math.max(5, Math.min(95, ((end - now) / total) * 100));
}

/** Free trial row (part 2): "Essai gratuit" with its countdown, then "Essai terminé". */
const TRIAL_STATUS = {
  running: { label: "Essai gratuit", icon: Sparkles, badge: "border-primary/30 bg-accent-soft text-accent-soft-foreground", ring: "text-primary" },
  ended: { label: "Essai terminé", icon: CircleX, badge: STATUS.expired.badge, ring: STATUS.expired.ring },
};

function YearCard({ row, now, facultyName }: { row: SubscriptionYearRow; now: number; facultyName: string }) {
  const expired = row.status === "expired";
  const status = row.trial ? TRIAL_STATUS[expired ? "ended" : "running"] : STATUS[row.status];
  const SourceIcon = SOURCE_ICONS[row.sourceLabel] ?? KeyRound;
  const trialRunning = row.trial && !expired;
  const periodDaysLeft = Math.max(0, Math.ceil((new Date(row.periodEnd).getTime() - now) / DAY_MS));

  return (
    <li
      className={cn(
        "flex gap-4 rounded-2xl border bg-card p-4 transition-shadow md:hover:shadow-card-hover",
        row.unlocksAllYears && row.status !== "expired" && "border-warning/40 shadow-[0_0_0_3px] shadow-warning/10",
      )}
    >
      <ProgressRing
        value={percentLeft(row, now)}
        label={row.status === "expired" ? "—" : `${periodDaysLeft} j`}
        srLabel={row.status === "expired" ? "Expiré" : `${periodDaysLeft} jours restants sur la période en cours`}
        barClassName={status.ring}
      />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {row.unlocksAllYears && <Crown className="size-4 text-warning" aria-hidden="true" />}
          <p className="font-semibold">
            {row.yearName} <span className="font-normal text-muted-foreground">· {facultyName}</span>
          </p>
          <Badge variant="outline" className={status.badge}>
            <status.icon aria-hidden="true" /> {status.label}
          </Badge>
        </div>
        {trialRunning && !row.renewed ? (
          <p className="text-sm">
            <TrialCountdown expiresAt={row.periodEnd} />
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {expired ? `${row.trial ? "Terminé" : "Expiré"} le ${formatDate(row.coverageEnd)}` : `Jusqu'au ${formatDate(row.periodEnd)}`}
          </p>
        )}
        {row.unlocksAllYears && <p className="text-xs text-warning">Toutes les années {deName(facultyName)} incluses (1ère à 6ème)</p>}

        {row.renewed && (
          <div className="mt-1 grid gap-1">
            {/* Current period (solid) then the renewal (striped) */}
            <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-1.5 w-full overflow-hidden rounded-full text-success" aria-hidden="true">
              <defs>
                <pattern id={`stripes-${row.facultyYearId}`} width="3" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="1.5" height="6" fill="currentColor" opacity="0.55" />
                </pattern>
              </defs>
              <rect width="100" height="6" className="fill-muted" />
              <rect width="100" height="6" fill={`url(#stripes-${row.facultyYearId})`} />
              <rect width={currentShare(row, now)} height="6" fill="currentColor" />
            </svg>
            <p className="flex items-center gap-1 text-xs font-medium text-success">
              <RefreshCw className="size-3" aria-hidden="true" /> Renouvelé jusqu&apos;au {formatDate(row.coverageEnd)}
            </p>
          </div>
        )}

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            <SourceIcon className="size-3" aria-hidden="true" /> {row.sourceLabel}
          </span>
          {(!expired || row.trial) && !(row.trial && row.renewed) && (
            <a href={`#year-${row.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              <RefreshCw className="size-3.5" aria-hidden="true" /> {row.trial ? "Activer" : "Renouveler"}
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export function SubscriptionList({ rows, now, facultyName }: { rows: SubscriptionYearRow[]; now: number; facultyName: string }) {
  return (
    <Card className="motion-safe:animate-rise-in">
      <CardHeader>
        <CardTitle>Mes abonnements</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <Empty className="border border-dashed py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CalendarX />
              </EmptyMedia>
              <EmptyTitle>Pas encore d&apos;année active</EmptyTitle>
              <EmptyDescription>Active un code ou choisis une année ci-dessous.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row flex-wrap justify-center">
              <Button asChild size="sm">
                <a href="#code">
                  <KeyRound /> J&apos;ai un code
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <a href="#years">Voir les années</a>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {rows.map((row) => (
              <YearCard key={row.facultyYearId} row={row} now={now} facultyName={facultyName} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
