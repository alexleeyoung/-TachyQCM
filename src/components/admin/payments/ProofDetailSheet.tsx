"use client";

import { useEffect, useState } from "react";

import { proofDetailAction } from "@/actions/admin-payments";
import { ReceiptImage } from "@/components/admin/payments/ReceiptImage";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { PAYMENT_METHOD_LABELS } from "@/lib/admin/payments";
import type { AdminStatus } from "@/lib/admin/status";
import { formatDate, formatDateTime, formatPrice } from "@/lib/format";
import type { ProofDetail } from "@/types/admin-payments";

interface ProofDetailSheetProps {
  /** The receipt to show; null closes the sheet. */
  proofId: string | null;
  onClose: () => void;
}

type Loaded = { id: string; detail: ProofDetail | null; error: string | null };

/** A reviewed receipt: image (or when it was deleted), decision, reason, the subscription created. */
export function ProofDetailSheet({ proofId, onClose }: ProofDetailSheetProps) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!proofId) return;
    let cancelled = false;
    (async () => {
      const result = await proofDetailAction({ proofId });
      if (cancelled) return;
      setLoaded(result.success ? { id: proofId, detail: result.data, error: null } : { id: proofId, detail: null, error: result.error });
    })();
    return () => {
      cancelled = true;
    };
  }, [proofId]);

  const current = loaded?.id === proofId ? loaded : null;

  return (
    <Sheet open={proofId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>Reçu de paiement</SheetTitle>
          <SheetDescription>{current?.detail ? current.detail.yearName : "Chargement…"}</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 p-4">
          {current?.error && <p className="text-sm text-destructive">{current.error}</p>}
          {!current && <DetailSkeleton />}
          {current?.detail && <DetailBody detail={current.detail} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DetailBody({ detail }: { detail: ProofDetail }) {
  const name = detail.studentName ?? detail.studentEmail ?? "Compte supprimé";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={PROOF_BADGE[detail.status]} />
        {detail.facultyHidden && <Badge variant="secondary">Faculté masquée</Badge>}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Étudiant</dt>
        <dd className="min-w-0 break-words">
          {name}
          {detail.studentName && <span className="block text-xs break-all text-muted-foreground">{detail.studentEmail}</span>}
        </dd>
        <dt className="text-muted-foreground">Niveau</dt>
        <dd>{detail.yearName}</dd>
        <dt className="text-muted-foreground">Montant</dt>
        <dd className="font-medium tabular-nums">
          {formatPrice(detail.amountDzd)} <span className="font-normal text-muted-foreground">· {PAYMENT_METHOD_LABELS.RECEIPT}</span>
        </dd>
        <dt className="text-muted-foreground">Envoyé le</dt>
        <dd>{formatDateTime(detail.createdAt)}</dd>
        {detail.paidOn && (
          <>
            <dt className="text-muted-foreground">Payé le</dt>
            <dd>{formatDate(detail.paidOn)}</dd>
          </>
        )}
        {detail.reference && (
          <>
            <dt className="text-muted-foreground">N° de transaction</dt>
            <dd className="font-mono break-all">{detail.reference}</dd>
          </>
        )}
        {detail.note && (
          <>
            <dt className="text-muted-foreground">Remarque</dt>
            <dd className="break-words">{detail.note}</dd>
          </>
        )}
        {detail.reviewedAt && (
          <>
            <dt className="text-muted-foreground">{detail.status === "REJECTED" ? "Refusé le" : "Approuvé le"}</dt>
            <dd>
              {formatDateTime(detail.reviewedAt)}
              {detail.reviewerName && <span className="text-muted-foreground"> par {detail.reviewerName}</span>}
            </dd>
          </>
        )}
        {detail.rejectionReason && (
          <>
            <dt className="text-muted-foreground">Motif</dt>
            <dd className="break-words">{detail.rejectionReason}</dd>
          </>
        )}
        {detail.status === "APPROVED" && (
          <>
            <dt className="text-muted-foreground">Abonnement</dt>
            <dd>
              {detail.subscription
                ? `Du ${formatDate(detail.subscription.startsAt)} au ${formatDate(detail.subscription.expiresAt)}`
                : "Aucun (compte supprimé)"}
            </dd>
          </>
        )}
      </dl>

      <ReceiptImage
        src={detail.imageUrl}
        alt={`Reçu de ${name}`}
        loading={false}
        missingText={
          detail.imagePurgedAt
            ? `Image supprimée le ${formatDate(detail.imagePurgedAt)} (90 jours après la vérification).`
            : "Image indisponible."
        }
        className="h-[28rem]"
      />
    </>
  );
}

const PROOF_BADGE = { PENDING: "proofPending", APPROVED: "proofApproved", REJECTED: "proofRejected" } as const satisfies Record<ProofDetail["status"], AdminStatus>;

function DetailSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true">
      <span className="sr-only">Chargement du reçu…</span>
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}
