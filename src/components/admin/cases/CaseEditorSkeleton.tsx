import { Skeleton } from "@/components/ui/skeleton";

export function CaseEditorSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5" aria-busy="true">
      <span className="sr-only">Chargement du cas clinique…</span>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className="h-3 w-56" />
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="h-72 rounded-2xl" aria-hidden="true" />
      <Skeleton className="h-48 rounded-2xl" aria-hidden="true" />
    </div>
  );
}
