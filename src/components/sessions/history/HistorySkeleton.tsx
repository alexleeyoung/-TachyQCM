import { Skeleton } from "@/components/ui/skeleton";

export function HistorySkeleton() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <span className="sr-only">Chargement des sessions…</span>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-5 w-32 rounded-md" />
      <div className="grid gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
