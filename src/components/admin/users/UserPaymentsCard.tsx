"use client";

import Link from "next/link";
import { useState } from "react";

import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { ProofDetailSheet } from "@/components/admin/payments/ProofDetailSheet";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPrice, formatShortDate } from "@/lib/format";
import type { UserCode, UserPayment, UserProof } from "@/types/admin-users";

const PROOF_BADGE = { PENDING: "proofPending", APPROVED: "proofApproved", REJECTED: "proofRejected" } as const;
const PAYMENT_STATUS = { PENDING: "en attente", PAID: "payé", FAILED: "échoué", CANCELED: "annulé" } as const;

/** The user's receipts (open the detail), redeemed codes (link to their batch) and online payments. */
export function UserPaymentsCard({ proofs, codes, payments }: { proofs: UserProof[]; codes: UserCode[]; payments: UserPayment[] }) {
  const [proofId, setProofId] = useState<string | null>(null);
  const empty = proofs.length + codes.length + payments.length === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Paiements et codes</CardTitle>
        {empty && <CardDescription>Aucun reçu, code ni paiement.</CardDescription>}
      </CardHeader>
      {!empty && (
        <CardContent>
          <ul className="divide-y rounded-xl border text-sm">
            {proofs.map((p) => (
              <li key={p.id} className="relative flex flex-wrap items-center gap-2 px-3 py-2 hover:bg-muted/50">
                <button type="button" onClick={() => setProofId(p.id)} className="font-medium outline-none after:absolute after:inset-0 focus-visible:underline">
                  Reçu {formatPrice(p.amountDzd)}
                </button>
                <span className="text-muted-foreground">· {p.label}</span>
                <StatusBadge status={PROOF_BADGE[p.status]} />
                <span className="ml-auto text-xs text-muted-foreground">{formatShortDate(p.createdAt)}</span>
              </li>
            ))}
            {codes.map((c) => (
              <li key={c.code} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="font-mono font-medium">{c.code}</span>
                <span className="text-muted-foreground">· {c.label} ·</span>
                <Link href={c.batchHref} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  lot {c.batchLabel ?? "Sans lot"}
                </Link>
                <span className="ml-auto text-xs text-muted-foreground">{formatShortDate(c.usedAt)}</span>
              </li>
            ))}
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="font-medium">En ligne {formatPrice(p.amountDzd)}</span>
                <span className="text-muted-foreground">
                  · {p.label} · {PAYMENT_STATUS[p.status]}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">{formatShortDate(p.createdAt)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
      <ProofDetailSheet proofId={proofId} onClose={() => setProofId(null)} />
    </Card>
  );
}
