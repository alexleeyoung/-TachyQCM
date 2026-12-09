import { CircleCheck, UserRound } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ExamAssignee } from "@/types/admin-team";

/** "Amine B." with a person icon, or a check once they marked the exam "Terminé". */
export function AssigneeChip({ assignee, you, className }: { assignee: ExamAssignee; you?: boolean; className?: string }) {
  const done = assignee.doneAt !== null;
  const Icon = done ? CircleCheck : UserRound;
  return (
    <span
      className={cn("inline-flex max-w-full items-center gap-1 text-sm", done ? "text-correct" : "text-foreground", className)}
      title={done ? `Terminé par ${assignee.name}` : `Attribué à ${assignee.name}`}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{you ? "Toi" : assignee.name}</span>
      <span className="sr-only">{done ? " (terminé)" : " (en cours)"}</span>
    </span>
  );
}
