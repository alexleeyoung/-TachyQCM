import { Skeleton } from "@/components/ui/skeleton";

export function FavoritesSkeleton() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <span className="sr-only">Chargement de tes favoris…</span>
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-10 w-full rounded-xl" />
      <div className="grid gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
