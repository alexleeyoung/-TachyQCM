import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RECEIPT_REVIEW_DELAY } from "@/lib/constants/payment";
import { formatDate, formatPrice } from "@/lib/format";
import type { ProofRequest, ProofStatus } from "@/types/subscription";

const STATUS: Record<ProofStatus, { label: string; className: string }> = {
  PENDING: { label: "En attente", className: "border-qcm/30 bg-qcm/10 text-qcm" },
  APPROVED: { label: "Approuvé", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  REJECTED: { label: "Refusé", className: "border-destructive/30 bg-destructive/10 text-destructive" },
};

/** "Mes demandes": status of the receipts the student sent. */
export function ProofRequests({ proofs }: { proofs: ProofRequest[] }) {
  if (proofs.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mes demandes</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {proofs.map((p) => {
            const status = STATUS[p.status];
            return (
              <li key={p.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{p.yearName}</p>
                  <span className="text-sm text-muted-foreground">· {formatPrice(p.amountDzd)}</span>
                  <Badge variant="outline" className={`ml-auto ${status.className}`}>
                    {status.label}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Envoyé le {formatDate(p.createdAt)}
                  {p.status === "PENDING" && ` · vérification ${RECEIPT_REVIEW_DELAY}`}
                  {p.reviewedAt && ` · traité le ${formatDate(p.reviewedAt)}`}
                </p>
                {p.status === "REJECTED" && p.rejectionReason && (
                  <p className="text-sm text-destructive">Motif : {p.rejectionReason}. Tu peux envoyer un nouveau reçu.</p>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
