import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SessionRow } from "@/components/dashboard/SessionRow";
import type { ContinueSession } from "@/types/dashboard";

interface ContinueSessionsProps {
  sessions: ContinueSession[];
  now: number;
}

export function ContinueSessions({ sessions, now }: ContinueSessionsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reprendre mes sessions</CardTitle>
        <CardDescription>Là où tu t&apos;es arrêté</CardDescription>
        <CardAction>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/sessions">Tout voir</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <EmptySessions />
        ) : (
          <ul className="divide-y">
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
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <BookOpen className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">Aucune session en cours</p>
      <p className="text-sm text-muted-foreground">
        Crée ta première session pour commencer à t&apos;entraîner.
      </p>
      <Button asChild size="sm" className="mt-2">
        <Link href="/sessions/new/qcm">
          <Plus /> Créer ma première session
        </Link>
      </Button>
    </div>
  );
}

export function ContinueSessionsSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-32" />
      </CardHeader>
      <CardContent className="space-y-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-1.5 w-full" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
