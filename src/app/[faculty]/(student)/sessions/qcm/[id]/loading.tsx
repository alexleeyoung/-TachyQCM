import { StatsSkeleton } from "@/components/sessions/history/stats/StatsSkeleton";

export default function Loading() {
  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 gap-6">
      <StatsSkeleton />
    </div>
  );
}
