import { cn } from "@/lib/utils";

/** Thin bar of used codes, then the count: "████░░ 162". */
export function UsageBar({ used, total, className }: { used: number; total: number; className?: string }) {
  const share = total === 0 ? 0 : Math.round((used / total) * 100);
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <progress
        value={used}
        max={Math.max(total, 1)}
        aria-label={`${used} utilisés sur ${total} (${share} %)`}
        className="h-1.5 w-20 overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
      />
      <span className="tabular-nums">{used}</span>
    </span>
  );
}
