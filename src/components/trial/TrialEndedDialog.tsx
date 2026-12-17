"use client";

import { ArrowRight, Clock } from "lucide-react";
import Link from "next/link";

import { TrialDialogShell } from "@/components/trial/TrialDialogShell";
import { Button } from "@/components/ui/button";
import { activateTrialHref } from "@/lib/subscriptions/trial-popup";
import { trialMoment } from "@/lib/subscriptions/trial";
import type { TrialPeriodView } from "@/types/trial";

/** Ended popup (T14): once per visit for 7 days after the end, then never. */
export function TrialEndedDialog({ open, onClose, trial }: { open: boolean; onClose: () => void; trial: TrialPeriodView }) {
  return (
    <TrialDialogShell
      open={open}
      onClose={onClose}
      top={
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground motion-safe:animate-pop-in" aria-hidden="true">
          <Clock className="size-7" />
        </span>
      }
      title="Ton essai est terminé"
      description={`Ton essai de ${trial.levelLabel} s'est terminé le ${trialMoment(new Date(trial.expiresAt))}.`}
    >
      <p className="text-center text-sm text-pretty">
        Tes sessions, tes réponses et tes favoris sont gardés : active ton abonnement pour tout retrouver.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="h-11 sm:order-1" onClick={onClose}>
          Plus tard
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
