import { TriangleAlert } from "lucide-react";

import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PendingProof } from "@/types/subscription";

interface ProofListItemProps {
  proof: PendingProof;
  active: boolean;
  now: number;
  onSelect: () => void;
}

/** One pending receipt in the queue's list: student, "3A · Oran", amount, sent when. */
export function ProofListItem({ proof, active, now, onSelect }: ProofListItemProps) {
  return (
    <button
      type="button"
      data-proof-item
      aria-current={active ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "grid w-full gap-1 px-3 py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted",
        active && "bg-primary/8 shadow-[inset_3px_0_0_var(--color-primary)]",
      )}
    >
      <span className="flex items-center gap-2">
        <span className="truncate font-medium">{proof.studentName ?? proof.studentEmail ?? "Compte supprimé"}</span>
        {proof.duplicates.length > 0 && (
          <TriangleAlert className="size-3.5 shrink-0 text-destructive" aria-label="Reçu possiblement déjà utilisé" />
        )}
        <span className="ml-auto shrink-0 font-medium tabular-nums">{formatPrice(proof.amountDzd)}</span>
      </span>
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="truncate">
          {proof.yearName}
          {proof.facultyHidden && " · Masquée"}
        </span>
        <span className="ml-auto shrink-0">
          <RelativeTime iso={proof.createdAt} now={now} />
        </span>
      </span>
    </button>
  );
}
