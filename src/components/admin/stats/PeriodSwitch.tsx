import Link from "next/link";

import { STAT_RANGES, STAT_RANGE_LABELS } from "@/lib/admin/stats";
import { cn } from "@/lib/utils";
import type { StatRange } from "@/types/admin-stats";

/** "Période : 30 j | 12 mois", as links (`?range=`) so a refresh or a shared link keeps it. */
export function PeriodSwitch({ range, basePath }: { range: StatRange; basePath: string }) {
  return (
    <nav aria-label="Période des chiffres" className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Période :</span>
      <span className="inline-flex rounded-lg border bg-card p-0.5">
        {STAT_RANGES.map((r) => (
          <Link
            key={r}
            href={r === "30d" ? basePath : `${basePath}?range=${r}`}
            scroll={false}
            aria-current={r === range ? "true" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              r === range ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {STAT_RANGE_LABELS[r]}
          </Link>
        ))}
      </span>
    </nav>
  );
}
