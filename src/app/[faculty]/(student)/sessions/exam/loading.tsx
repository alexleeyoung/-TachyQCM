import { HistorySkeleton } from "@/components/sessions/history/HistorySkeleton";

export default function Loading() {
  return (
    <div className="mx-auto grid w-full max-w-4xl min-w-0 gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Anciennes sessions par examen</h1>
      </div>
      <HistorySkeleton />
    </div>
  );
}
