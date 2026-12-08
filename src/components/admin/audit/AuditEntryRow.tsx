import { ActorAvatar, AuditActionBadge, AuditFacultyChip, EntityTypeBadge, actorName } from "@/components/admin/audit/AuditBits";
import { formatDateTime, formatTime } from "@/lib/format";
import type { AuditListItem } from "@/types/admin-audit";

interface AuditEntryRowProps {
  item: AuditListItem;
  onOpen: (id: string) => void;
  /** Time only under a day header; the full date elsewhere ("Historique" cards). */
  timeOnly?: boolean;
  /** Hide the faculty and type where the context already gives them. */
  compact?: boolean;
}

/** One change: who, the sentence, badges and time. The whole row opens the diff sheet. */
export function AuditEntryRow({ item, onOpen, timeOnly = false, compact = false }: AuditEntryRowProps) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item.id)}
      className="flex w-full items-start gap-3 px-3 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <ActorAvatar actor={item.actor} className="mt-0.5" />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="text-sm break-words">
          <span className="font-medium">{actorName(item.actor)}</span> {item.summary}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <AuditActionBadge action={item.action} />
          {!compact && <EntityTypeBadge type={item.entityType} />}
          {!compact && <AuditFacultyChip faculty={item.faculty} />}
          <time dateTime={item.createdAt} className="text-xs text-muted-foreground tabular-nums">
            {timeOnly ? formatTime(item.createdAt) : formatDateTime(item.createdAt)}
          </time>
        </span>
      </span>
    </button>
  );
}
