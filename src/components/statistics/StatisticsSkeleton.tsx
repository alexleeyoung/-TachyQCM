import { RegularityCardSkeleton } from "@/components/statistics/RegularityCard";
import { StatisticsTilesSkeleton } from "@/components/statistics/StatisticsTiles";
import { Skeleton } from "@/components/ui/skeleton";

/** Tiles and four module rows while the numbers load. */
export function StatisticsSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <span className="sr-only">Chargement des statistiques…</span>
      <StatisticsTilesSkeleton />
      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:p-5" aria-hidden="true">
        <Skeleton className="h-5 w-32" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-2 w-full" />
          </div>
        ))}
      </div>
      <RegularityCardSkeleton />
    </div>
  );
}
