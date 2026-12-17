import { FileText, History, ListChecks } from "lucide-react";
import type { ReactNode } from "react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EXAM_HISTORY_PATH, HISTORY_PATH } from "@/lib/sessions/history";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

/** Page width; room at the bottom for the sticky start bar below lg. */
export function BuilderFrame({ children }: { children: ReactNode }) {
  return <div className="mx-auto grid w-full max-w-6xl gap-6 pb-20 lg:pb-0">{children}</div>;
}

const HEADER_VARIANTS = {
  qcm: {
    title: "Session par QCM",
    description: "Choisis tes modules et tes cours, affine avec les filtres : le nombre de questions se met à jour en direct.",
    icon: ListChecks,
    chip: "bg-qcm/12 text-qcm ring-qcm/20",
  },
  exam: {
    title: "Session par examen",
    description: `Choisis jusqu'à ${MAX_SESSION_EXAMS} examens : ils s'enchaînent dans l'ordre de ta sélection, comme le jour J.`,
    icon: FileText,
    chip: "bg-qcs/12 text-qcs ring-qcs/20",
  },
} as const;

interface BuilderHeaderProps {
  yearName?: string;
  variant?: keyof typeof HEADER_VARIANTS;
  /** "Anciennes sessions" link (of this variant's list) for this year. */
  historyYearSlug?: string;
}

export function BuilderHeader({ yearName, variant = "qcm", historyYearSlug }: BuilderHeaderProps) {
  const v = HEADER_VARIANTS[variant];
  const historyHref = variant === "exam" ? EXAM_HISTORY_PATH : HISTORY_PATH;
  return (
    <header className="flex flex-wrap items-start gap-4 motion-safe:animate-rise-in">
      <span className={cn("hidden size-12 shrink-0 items-center justify-center rounded-2xl ring-1 sm:flex", v.chip)}>
        <v.icon className="size-6" aria-hidden="true" />
      </span>
      <div className="min-w-0 space-y-1">
        <p className="eyebrow">Nouvelle session</p>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight md:text-3xl">
          {v.title}
          {yearName && (
            <Badge variant="secondary" className="text-sm font-medium">
              {yearName}
            </Badge>
          )}
        </h1>
        <p className="text-sm text-muted-foreground md:text-base">{v.description}</p>
      </div>
      {historyYearSlug && (
        <Button variant="ghost" size="sm" asChild className="ml-auto rounded-xl text-muted-foreground">
          <FacultyLink href={`${historyHref}?year=${historyYearSlug}`}>
            <LinkPendingIcon>
              <History />
            </LinkPendingIcon>
            Voir mes anciennes sessions
          </FacultyLink>
        </Button>
      )}
    </header>
  );
}

function SectionSkeleton({ rows }: { rows: number }) {
  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-7 rounded-lg" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: rows }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** Mirrors the builder: quick starts, name, 3 steps, and the summary column from lg. */
export function BuilderBodySkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23rem]" aria-busy="true">
      <span className="sr-only">Chargement du créateur de session…</span>
      <div className="grid min-w-0 gap-5">
        <div className="grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-12 rounded-xl" />
        <SectionSkeleton rows={3} />
        <SectionSkeleton rows={2} />
        <SectionSkeleton rows={1} />
      </div>
      <Card className="hidden lg:flex">
        <CardContent className="grid gap-5">
          <Skeleton className="mx-auto h-10 w-24" />
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
        </CardContent>
      </Card>
    </div>
  );
}

export function BuilderSkeleton() {
  return (
    <BuilderFrame>
      <BuilderHeader />
      <BuilderBodySkeleton />
    </BuilderFrame>
  );
}
