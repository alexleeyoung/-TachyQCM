import { CircleAlert, CircleHelp, Clock3, ImageOff, Megaphone, SpellCheck2, TriangleAlert, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { REASON_LABELS, suspectText } from "@/lib/admin/reports";
import { cn } from "@/lib/utils";
import type { SuspectInfo } from "@/types/admin-reports";
import type { ReportReasonCode } from "@/types/player";

const REASON_LOOK: Record<ReportReasonCode, { icon: LucideIcon; className: string }> = {
  WRONG_ANSWER: { icon: CircleAlert, className: "bg-red-500/12 text-red-700 dark:text-red-400" },
  IMAGE_MISSING: { icon: ImageOff, className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  OUTDATED: { icon: Clock3, className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  TYPO: { icon: SpellCheck2, className: "bg-sky-500/12 text-sky-700 dark:text-sky-400" },
  OTHER: { icon: CircleHelp, className: "bg-muted text-muted-foreground" },
};

/** "Réponse fausse ×6": the reason, with how many reports gave it. */
export function ReportReasonBadge({ reason, count, className }: { reason: ReportReasonCode; count?: number; className?: string }) {
  const look = REASON_LOOK[reason];
  return (
    <Badge variant="secondary" className={cn("gap-1 border-transparent font-medium", look.className, className)}>
      <look.icon className="size-3" aria-hidden="true" />
      {REASON_LABELS[reason]}
      {count !== undefined && count > 1 && <span className="tabular-nums">×{count}</span>}
    </Badge>
  );
}

/** R2: a sub admin asked an admin about this question. */
export function EscalatedBadge({ note }: { note?: string }) {
  return (
    <Badge variant="secondary" className="gap-1 border-transparent bg-orange-500/15 font-medium text-orange-700 dark:text-orange-300" title={note || undefined}>
      <Megaphone className="size-3" aria-hidden="true" />
      Escaladé
    </Badge>
  );
}

/** G5: "61 % ont choisi B (marquée fausse)". */
export function SuspectBadge({ suspect, short = false }: { suspect: SuspectInfo; short?: boolean }) {
  return (
    <Badge variant="secondary" className="gap-1 border-transparent bg-violet-500/12 font-medium text-violet-700 dark:text-violet-300" title={suspectText(suspect)}>
      <TriangleAlert className="size-3" aria-hidden="true" />
      {short ? `${suspect.share} % → ${suspect.label}` : suspectText(suspect)}
    </Badge>
  );
}
