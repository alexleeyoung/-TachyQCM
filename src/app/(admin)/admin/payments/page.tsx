import type { Metadata } from "next";
import { Suspense } from "react";

import { ProofReviewCard } from "@/components/admin/payments/ProofReviewCard";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/server/auth";
import { listPendingProofs } from "@/server/payment-proofs";

export const metadata: Metadata = { title: "Reçus de paiement" };

export default function AdminPaymentsPage() {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reçus de paiement</h1>
        <p className="text-sm text-muted-foreground">Reçus CCP / BaridiMob en attente, du plus ancien au plus récent.</p>
      </div>
      <Suspense fallback={<QueueSkeleton />}>
        <PendingQueue />
      </Suspense>
    </div>
  );
}

async function PendingQueue() {
  // Receipts are money: admins only (sub admins are sent to their workspace)
  await requirePermission("payments.review");
  const proofs = await listPendingProofs();

  if (proofs.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">Aucun reçu en attente. 🎉</CardContent>
      </Card>
    );
  }
  return (
    <>
      <p className="text-sm font-medium">{proofs.length === 1 ? "1 reçu en attente" : `${proofs.length} reçus en attente`}</p>
      <ul className="grid gap-4">
        {proofs.map((proof) => (
          <li key={proof.id}>
            <ProofReviewCard proof={proof} />
          </li>
        ))}
      </ul>
    </>
  );
}

function QueueSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement des reçus…</span>
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-48 w-full rounded-2xl" />
      ))}
    </div>
  );
}
