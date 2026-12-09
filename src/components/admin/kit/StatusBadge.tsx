import { Badge } from "@/components/ui/badge";
import { STATUS_META, type AdminStatus } from "@/lib/admin/status";
import { cn } from "@/lib/utils";

const TONES = {
  green: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  orange: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  red: "bg-red-500/12 text-red-700 dark:text-red-400",
  grey: "bg-muted text-muted-foreground",
  blue: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
} as const;

/** One color per status, the same on every admin screen. */
export function StatusBadge({ status, className }: { status: AdminStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <Badge variant="secondary" className={cn("gap-1.5 border-transparent font-medium", TONES[meta.tone], className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}
