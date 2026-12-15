import { Badge } from "@/components/ui/badge";
import type { CommentStatus } from "@/lib/comments/moderation";
import { cn } from "@/lib/utils";

const LOOK: Record<CommentStatus, { label: string; className: string }> = {
  visible: { label: "Visible", className: "border-success/40 text-success" },
  pending: { label: "Masqué (signalements)", className: "border-warning/40 bg-warning-soft text-warning" },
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
