import { Badge } from "@/components/ui/badge";
import type { CommentStatus } from "@/lib/comments/moderation";
import { cn } from "@/lib/utils";

const LOOK: Record<CommentStatus, { label: string; className: string }> = {
  visible: { label: "Visible", className: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400" },
  pending: { label: "Masqué (signalements)", className: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300" },
  hidden: { label: "Masqué", className: "border-wrong/40 bg-wrong/10 text-wrong" },
  deleted: { label: "Supprimé", className: "border-border text-muted-foreground" },
};

export function CommentStatusBadge({ status, className }: { status: CommentStatus; className?: string }) {
  const look = LOOK[status];
  return (
    <Badge variant="outline" className={cn(look.className, className)}>
      {look.label}
    </Badge>
  );
}
