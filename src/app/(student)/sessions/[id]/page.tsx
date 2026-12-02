import { ArrowLeft, CircleCheck, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/auth";
import { getSessionSummary } from "@/server/sessions";

export const metadata: Metadata = { title: "Session · TachyQCM" };

// TEMPORARY: replaced by the session player (next feature).
export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-2xl" />}>
        <SessionCreated params={params} />
      </Suspense>
    </div>
  );
}

async function SessionCreated({ params }: { params: PageProps<"/sessions/[id]">["params"] }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const session = await getSessionSummary(user.id, id);
  if (!session) notFound();

  const yearQuery = `?year=${session.studyYear.slug}`;
  return (
    <Card className="motion-safe:animate-rise-in">
      <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-correct/12 text-correct ring-1 ring-correct/20">
          <CircleCheck className="size-7 motion-safe:animate-pop-in" aria-hidden="true" />
        </span>
        <p className="eyebrow">Session créée</p>
        <h1 className="text-xl font-semibold tracking-tight text-balance">{session.name}</h1>
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="secondary">{session.studyYear.name}</Badge>
          <Badge variant="secondary" className="tabular-nums">
            {session.questionsCount} questions
          </Badge>
          <Badge variant="secondary">
            {session.timing === "EXAM" ? `Examen · ${session.timeLimitMinutes} min` : "Entraînement"}
          </Badge>
          {session.shuffle && <Badge variant="secondary">Mélangée</Badge>}
        </div>
        <p className="max-w-sm text-sm text-muted-foreground">
          Le lecteur de questions arrive bientôt : ta session est enregistrée et t&apos;attendra sur le tableau de bord.
        </p>
        <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={`/dashboard${yearQuery}`}>
              <LinkPendingIcon>
                <ArrowLeft />
              </LinkPendingIcon>
              Tableau de bord
            </Link>
          </Button>
          <Button asChild className="rounded-xl">
            <Link href={`/sessions/new/qcm${yearQuery}`}>
              <LinkPendingIcon>
                <Plus />
              </LinkPendingIcon>
              Nouvelle session
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
