import { DashboardSkeleton } from "@/components/dashboard/DashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";

// First paint, before the user's shell data and sidebar cookie are read.
// Mirrors the real shell: sidebar from 1024px, top bar, bottom nav below 768px.
// The main area shows the dashboard skeleton (the only student page so far).
export function ShellSkeleton() {
  return (
    <div className="flex min-h-svh" aria-busy="true">
      <span className="sr-only">Chargement…</span>
      <SidebarSkeleton />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBarSkeleton />
        <div className="flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-10">
          <DashboardSkeleton />
        </div>
        <BottomNavSkeleton />
      </div>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <div className="hidden w-(--sidebar-width,16rem) shrink-0 flex-col gap-6 border-r bg-sidebar p-2 pt-6 lg:flex">
      <div className="space-y-1 px-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex h-10 items-center gap-2 px-2">
            <Skeleton className="size-4 rounded" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        ))}
      </div>
      <div className="flex-1 space-y-2 px-1">
        <Skeleton className="mx-2 h-3 w-16" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex h-9 items-center gap-2 px-2">
            <Skeleton className="size-4 rounded" />
            <Skeleton className="h-3.5 w-32" />
          </div>
        ))}
      </div>
      <Skeleton className="h-16 rounded-2xl" />
    </div>
  );
}

function TopBarSkeleton() {
  return (
    <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border/60 px-3 md:px-6">
      <Skeleton className="size-7 rounded-md" />
      <Skeleton className="size-8 rounded-lg" />
      <Skeleton className="hidden h-4 w-24 sm:block" />
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <Skeleton className="h-8 w-34 rounded-xl" />
        <Skeleton className="size-8 rounded-full" />
        <Skeleton className="size-8 rounded-full" />
      </div>
    </div>
  );
}

function BottomNavSkeleton() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border/60 bg-background/80 pb-[env(safe-area-inset-bottom)] md:hidden">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex h-16 flex-col items-center justify-center gap-1.5">
          <Skeleton className="size-5 rounded" />
          <Skeleton className="h-2.5 w-10" />
        </div>
      ))}
    </div>
  );
}
