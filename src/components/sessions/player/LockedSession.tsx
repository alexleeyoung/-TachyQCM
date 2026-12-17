import { ArrowLeft, Lock, RefreshCw, Sparkles } from "lucide-react";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { TRIAL_LOCKED_TEXT } from "@/lib/subscriptions/trial";

import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Button } from "@/components/ui/button";

/** Session of a year whose access expired: locked, not deleted (renewing unlocks it as it was). */
export function LockedSession({ name, year, fromTrial = false }: { name: string; year: { name: string; slug: string }; fromTrial?: boolean }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <div className="grid max-w-md justify-items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-card motion-safe:animate-rise-in">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Lock className="size-7" aria-hidden="true" />
        </span>
        <p className="eyebrow">Session verrouillée</p>
        <h1 className="text-xl font-semibold tracking-tight text-balance">{name}</h1>
        <p className="text-sm text-muted-foreground">
          {fromTrial
            ? TRIAL_LOCKED_TEXT
            : `Ton accès à la ${year.name} a expiré. Ta session est gardée telle quelle : renouvelle ton accès pour la reprendre.`}
        </p>
        <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button asChild variant="outline">
            <FacultyLink href="/dashboard">
              <LinkPendingIcon>
                <ArrowLeft />
              </LinkPendingIcon>
              Tableau de bord
            </FacultyLink>
          </Button>
          <Button asChild>
            <FacultyLink href={`/subscription#year-${year.slug}`}>
              <LinkPendingIcon>{fromTrial ? <Sparkles /> : <RefreshCw />}</LinkPendingIcon>
              {fromTrial ? "Activer" : "Renouveler"}
            </FacultyLink>
          </Button>
        </div>
      </div>
    </div>
  );
}
