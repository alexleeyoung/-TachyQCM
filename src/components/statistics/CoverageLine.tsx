import { coveragePercent } from "@/lib/statistics";
import { cn } from "@/lib/utils";

/**
 * "Vues 45 / 120" with a thin bar in a muted color (never the mastery colors, so it can't be
 * mistaken for the success-rate bar).
 */
export function CoverageLine({ seen, total, className }: { seen: number; total: number; className?: string }) {
  const pct = coveragePercent(seen, total) ?? 0;
  const width = pct === 0 ? 0 : Math.max(2, pct);
  return (
    <span className={cn("flex min-w-0 items-center gap-2 text-xs text-muted-foreground", className)}>
      <span className="shrink-0 tabular-nums">
        Vues {seen.toLocaleString("fr-FR")} / {total.toLocaleString("fr-FR")}
      </span>
      <span className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-muted sm:w-24" aria-hidden="true">
        <svg className="block h-1 w-full" role="presentation">
          <rect x="0" y="0" height="4" width={`${width}%`} rx="2" className="fill-muted-foreground/60" />
        </svg>
      </span>
    </span>
  );
}
