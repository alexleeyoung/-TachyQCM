import { Skeleton } from "@/components/ui/skeleton";

/** Same frame as the numbers: 4 KPI cards, then two rows of two chart cards. */
export function StatsSkeleton({ label = "les chiffres" }: { label?: string }) {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement de {label}…</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-26 rounded-2xl" />
        ))}
      </div>
      {[0, 1].map((row) => (
        <div key={row} className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ))}
    </div>
  );
}

export function TableCardSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <span className="sr-only">Chargement de {label}…</span>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}
