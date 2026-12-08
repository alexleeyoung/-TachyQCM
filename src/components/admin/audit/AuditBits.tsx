import { UserRoundX } from "lucide-react";

import { UserAvatar } from "@/components/admin/users/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { AUDIT_ACTION_LABELS, entityTypeLabel } from "@/lib/admin/audit";
import { cn } from "@/lib/utils";
import type { AuditActionName, AuditActor } from "@/types/admin-audit";

const ACTION_TONE: Record<AuditActionName, string> = {
  CREATE: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  UPDATE: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  DELETE: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  PUBLISH: "border-primary/30 bg-primary/10 text-primary",
};

export function AuditActionBadge({ action, className }: { action: AuditActionName; className?: string }) {
  return (
    <Badge variant="outline" className={cn("font-normal", ACTION_TONE[action], className)}>
      {AUDIT_ACTION_LABELS[action]}
    </Badge>
  );
}

export function EntityTypeBadge({ type }: { type: string }) {
  return (
    <Badge variant="secondary" className="font-normal">
      {entityTypeLabel(type)}
    </Badge>
  );
}

/** The account's avatar, or a neutral one for a deleted account. */
export function ActorAvatar({ actor, className }: { actor: AuditActor | null; className?: string }) {
  if (actor) return <UserAvatar user={actor} className={className} />;
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground", className)}>
      <UserRoundX className="size-4" aria-hidden="true" />
    </span>
  );
}

export function actorName(actor: AuditActor | null): string {
  return actor ? (actor.name ?? actor.email) : "Utilisateur supprimé";
}

/** Faculty chip with its color ("Oran"), or "Toutes les facultés" for global rows. */
export function AuditFacultyChip({ faculty }: { faculty: { name: string; color: string } | null }) {
  if (!faculty) return <span className="text-xs whitespace-nowrap text-muted-foreground">Toutes les facultés</span>;
  return (
    <span data-faculty-color={faculty.color} className="inline-flex items-center gap-1 text-xs whitespace-nowrap">
      <span className="size-1.5 rounded-full bg-faculty" aria-hidden="true" />
      {faculty.name}
    </span>
  );
}
