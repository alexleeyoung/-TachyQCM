"use client";

import { ArrowRight, Hourglass } from "lucide-react";
import Link from "next/link";

import { TrialDialogShell } from "@/components/trial/TrialDialogShell";
import { Button } from "@/components/ui/button";
import { useMinuteNow } from "@/hooks/use-minute-now";
import { activateTrialHref } from "@/lib/subscriptions/trial-popup";
import { shortTimeLeft, timeLeft, timeLeftText, trialEndText, trialUsedPercent } from "@/lib/subscriptions/trial";
import { cn } from "@/lib/utils";
import type { TrialPeriodView } from "@/types/trial";

export function LevelChip({ label }: { label: string }) {
  return (
    <span className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-soft-foreground">
      {label}
    </span>
  );
}

/** Trial popup (T13, T15): time left, the bar of the time used, "Activer mon abonnement". */
export function TrialRunningDialog({ open, onClose, trial }: { open: boolean; onClose: () => void; trial: TrialPeriodView }) {
  const now = useMinuteNow();
  const expiresAt = new Date(trial.expiresAt);
  const left = timeLeft(expiresAt, new Date(now));
  const used = trialUsedPercent(new Date(trial.startsAt), expiresAt, new Date(now));

  return (
    <TrialDialogShell
      open={open}
      onClose={onClose}
      top={
        <div className="grid justify-items-center gap-2">
          <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-soft-foreground motion-safe:animate-pop-in" aria-hidden="true">
            <Hourglass className="size-7" />
          </span>
          <LevelChip label={trial.levelLabel} />
        </div>
      }
      title="Essai gratuit"
      description={
        <span className="grid gap-0.5">
          <span className="text-lg font-semibold text-foreground" suppressHydrationWarning>
            Il te reste {timeLeftText(left)}
          </span>
          <span suppressHydrationWarning>{trialEndText(expiresAt)}</span>
        </span>
      }
    >
      <div className="grid gap-1.5">
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Temps d'essai utilisé"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(used)}
        >
          {/* Width from the time used: an SVG keeps it without inline styles */}
          <svg viewBox="0 0 100 2" preserveAspectRatio="none" className="block size-full" aria-hidden="true">
            <rect width={used} height="2" className={cn(left.lastDay ? "fill-warning" : "fill-success")} />
          </svg>
        </div>
        {left.lastDay && (
          <p className="text-center text-sm font-semibold text-warning" suppressHydrationWarning>
            Plus que {shortTimeLeft(left)}
          </p>
        )}
      </div>
      <p className="text-center text-sm text-muted-foreground text-pretty">
        Pour continuer après ton essai, active ton abonnement. Tes sessions, tes réponses et tes statistiques seront gardées.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="h-11 sm:order-1" onClick={onClose}>
          Continuer mon essai
        </Button>
        <Button asChild className="h-11 sm:order-2" autoFocus>
          <Link href={activateTrialHref(trial)} onClick={onClose}>
            Activer mon abonnement <ArrowRight />
          </Link>
        </Button>
      </div>
    </TrialDialogShell>
  );
}
