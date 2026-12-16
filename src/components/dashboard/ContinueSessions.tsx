import { FacultyLink } from "@/components/faculty/FacultyLink";
import { ArrowRight, BookOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SessionRow } from "@/components/dashboard/SessionRow";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import type { ContinueSession } from "@/types/dashboard";

interface ContinueSessionsProps {
  sessions: ContinueSession[];
  now: number;
}

export function ContinueSessions({ sessions, now }: ContinueSessionsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold tracking-tight">Reprendre mes sessions</CardTitle>
        <CardDescription>Là où tu t&apos;es arrêté</CardDescription>
        <CardAction>
          <Button variant="ghost" size="sm" asChild className="rounded-xl text-muted-foreground hover:text-foreground">
            <FacultyLink href="/sessions/qcm">
              Tout voir{" "}
              <LinkPendingIcon>
                <ArrowRight />
              </LinkPendingIcon>
            </FacultyLink>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <EmptySessions />
        ) : (
          <ul className="space-y-1">
            {sessions.map((session) => (
              <SessionRow key={session.id} session={session} now={now} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function EmptySessions() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <BookOpen className="size-6" aria-hidden="true" />
      </span>
      <p className="mt-1 font-semibold">Aucune session en cours</p>
      <p className="max-w-xs text-sm text-muted-foreground">
        Crée ta première session pour commencer à t&apos;entraîner.
      </p>
      <Button asChild size="sm" className="mt-2 rounded-xl">
        <FacultyLink href="/sessions/new/qcm">
          <LinkPendingIcon>
            <Plus />
          </LinkPendingIcon>{" "}
          Créer ma première session
        </FacultyLink>
      </Button>
    </div>
  );
}

export function ContinueSessionsSkeleton() {
  return (
    <Card aria-busy="true">
      <span className="sr-only">Chargement des sessions…</span>
      <CardHeader>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-32" />
      </CardHeader>
      <CardContent className="space-y-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-start gap-3">
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-1.5 w-full" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
