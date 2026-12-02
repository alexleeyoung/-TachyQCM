import type { ReactNode } from "react";
import { ContinueSessionsSkeleton } from "@/components/dashboard/ContinueSessions";
import { GreetingSkeleton } from "@/components/dashboard/Greeting";
import { NewSessionCards } from "@/components/dashboard/NewSessionCards";
import { QuickStatsSkeleton } from "@/components/dashboard/QuickStats";
import { SubscriptionsCardSkeleton } from "@/components/dashboard/SubscriptionsCard";
import { WeakestCoursesSkeleton } from "@/components/dashboard/WeakestCourses";

/** Page width and vertical rhythm of the dashboard. */
export function DashboardPageFrame({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl space-y-6 md:space-y-8">{children}</div>;
}

// Two columns from 1280px (main + narrower right column), one column below.
export function BodyColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid gap-6 md:gap-8 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0 space-y-6 motion-safe:animate-rise-in motion-safe:[animation-delay:120ms] md:space-y-8">
        {main}
      </div>
      <div className="space-y-6 motion-safe:animate-rise-in motion-safe:[animation-delay:180ms] md:space-y-8">
        {side}
      </div>
    </div>
  );
}

export function DashboardBodySkeleton() {
  return (
    <BodyColumns
      main={
        <>
          <ContinueSessionsSkeleton />
          <WeakestCoursesSkeleton />
        </>
      }
      side={
        <>
          <QuickStatsSkeleton />
          <SubscriptionsCardSkeleton />
        </>
      }
    />
  );
}

/** Whole dashboard while it loads: route loading.tsx and the shell's first paint. */
export function DashboardSkeleton() {
  return (
    <DashboardPageFrame>
      <GreetingSkeleton />
      <NewSessionCards />
      <DashboardBodySkeleton />
    </DashboardPageFrame>
  );
}
