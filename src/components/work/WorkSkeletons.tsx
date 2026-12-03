import { Skeleton } from "@/components/ui/skeleton";
import type { WorkView } from "@/lib/view";

/** First paint of a work area, before the session and counts are read. */
export function WorkShellSkeleton({ area }: { area: WorkView }) {
  return (
    <div data-view={area} className="flex min-h-svh" aria-busy="true">
      <span className="sr-only">Chargement…</span>
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-50 h-0.5 bg-primary" />
      <div className="hidden w-(--sidebar-width,16rem) shrink-0 flex-col gap-5 border-r bg-sidebar p-2 pt-6 lg:flex">
        {[3, 2, 3].map((rows, s) => (
          <div key={s} className="space-y-1 px-1">
            {s > 0 && <Skeleton className="mx-2 mb-2 h-3 w-16" />}
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex h-10 items-center gap-2 px-2">
                <Skeleton className="size-4 rounded" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border/60 px-3 md:px-6">
          <Skeleton className="size-7 rounded-md" />
          <Skeleton className="size-9 rounded-xl" />
          <Skeleton className="h-5 w-24 rounded-full" />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Skeleton className="hidden h-9 w-52 rounded-xl md:block" />
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        </div>
        <div className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <WorkHomeSkeleton />
        </div>
      </div>
    </div>
  );
}

/** The admin and workspace home pages while their counts load. */
export function WorkHomeSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;accueil…</span>
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-28 rounded-2xl" />
    </div>
  );
}
