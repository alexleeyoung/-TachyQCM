import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder of one question card (also used while a block loads). */
export function PlayerSkeletonCard() {
  return (
    <div aria-busy="true" className="grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-6">
      <span className="sr-only">Chargement de la question…</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-7 w-3/4" />
      <div className="grid gap-2 pt-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** Whole player while the page loads: top bar, question, map panel. */
export function PlayerSkeleton() {
  return (
    <div className="min-h-svh">
      <div className="sticky top-0 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:px-6">
          <Skeleton className="h-8 w-20" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="size-8" />
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl gap-6 px-3 pt-4 sm:px-4 md:px-6 md:pt-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <PlayerSkeletonCard />
        <div aria-hidden="true" className="hidden h-96 rounded-2xl border bg-card p-4 lg:grid lg:grid-cols-6 lg:content-start lg:gap-2">
          {Array.from({ length: 24 }, (_, i) => (
            <Skeleton key={i} className="aspect-square rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}
