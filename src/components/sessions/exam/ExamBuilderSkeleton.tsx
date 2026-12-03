import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BuilderFrame, BuilderHeader } from "@/components/sessions/new/BuilderLayout";

/** Mirrors the exam builder: name, module chips, 6 cards, and the tray from lg. */
export function ExamBuilderBodySkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23rem]" aria-busy="true">
      <span className="sr-only">Chargement des examens…</span>
      <div className="grid min-w-0 gap-6">
        <Skeleton className="h-12 rounded-xl" />
        <div className="flex gap-2 overflow-hidden">
          {["w-16", "w-28", "w-24", "w-32"].map((w) => (
            <Skeleton key={w} className={`h-9 shrink-0 rounded-full ${w}`} />
          ))}
        </div>
        <div className="grid gap-3">
          <Skeleton className="h-5 w-40" />
          <ExamCardsSkeleton />
        </div>
      </div>
      <Card className="hidden lg:flex">
        <CardContent className="grid gap-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
        </CardContent>
      </Card>
    </div>
  );
}

/** Grid of card placeholders (also while a Statut filter waits for the progress). */
export function ExamCardsSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-2xl" />
      ))}
    </div>
  );
}

export function ExamBuilderSkeleton() {
  return (
    <BuilderFrame>
      <BuilderHeader variant="exam" />
      <ExamBuilderBodySkeleton />
    </BuilderFrame>
  );
}
