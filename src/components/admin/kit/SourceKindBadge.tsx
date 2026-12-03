import { Badge } from "@/components/ui/badge";
import { SOURCE_KIND_LABELS, type SourceKind } from "@/lib/sessions/filters";
import { cn } from "@/lib/utils";

const KIND_TONES: Record<SourceKind, string> = {
  EXTERNAT: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  INTERNAT: "bg-violet-500/12 text-violet-700 dark:text-violet-400",
  RESIDANAT: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

/** Externat / Internat / Résidanat, one color each on every admin screen. */
export function SourceKindBadge({ kind, className }: { kind: SourceKind; className?: string }) {
  return (
    <Badge variant="secondary" className={cn(KIND_TONES[kind], className)}>
      {SOURCE_KIND_LABELS[kind]}
    </Badge>
  );
}
