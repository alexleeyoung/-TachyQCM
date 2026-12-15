"use client";

import { Check, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { ReceiptImage } from "@/components/admin/payments/ReceiptImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { formatDate, formatPrice } from "@/lib/format";
import { REJECTION_REASONS, type RejectionReason as Reason } from "@/lib/subscriptions/receipts";
import { cn } from "@/lib/utils";
import type { PendingProof } from "@/types/subscription";

interface ProofReviewPanelProps {
  proof: PendingProof;
  imageUrl: string | null;
  imageLoading: boolean;
  /** The reject form is open (button or R). */
  rejecting: boolean;
  onRejectingChange: (open: boolean) => void;
  onApprove: () => void;
  onReject: (reason: Reason, details: string) => void;
  now: number;
}

/**
 * The selected receipt: the image large (zoom), what the student sent, duplicate warning,
 * Approuver (A) and Refuser (R) with reason chips. Remounted for each receipt (`key`).
 */
export function ProofReviewPanel({ proof, imageUrl, imageLoading, rejecting, onRejectingChange, onApprove, onReject, now }: ProofReviewPanelProps) {
  const name = proof.studentName ?? proof.studentEmail ?? "Compte supprimé";
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <ReceiptImage
        src={imageUrl}
        alt={`Reçu de ${name}`}
        loading={proof.hasImage && imageLoading}
        missingText={proof.hasImage ? "Image indisponible (stockage non configuré)." : "Image supprimée."}
        className="xl:h-[calc(100dvh-14rem)] xl:min-h-96"
      />

      <div className="grid content-start gap-4">
        <Card className="gap-3 px-4 py-4">
          <div className="grid gap-0.5">
            <p className="font-semibold">{name}</p>
            {proof.studentName && <p className="text-sm break-all text-muted-foreground">{proof.studentEmail}</p>}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Niveau</dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              {proof.yearName}
              {proof.facultyHidden && <Badge variant="secondary">Masquée</Badge>}
            </dd>
            <dt className="text-muted-foreground">Montant attendu</dt>
            <dd>
              <span className="font-medium tabular-nums">{formatPrice(proof.amountDzd)}</span>
              {proof.amountDzd !== proof.currentPriceDzd && (
                <span className="block text-xs text-muted-foreground">prix actuel {formatPrice(proof.currentPriceDzd)}</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Envoyé</dt>
            <dd>
              <RelativeTime iso={proof.createdAt} now={now} />
            </dd>
            {proof.paidOn && (
              <>
                <dt className="text-muted-foreground">Payé le</dt>
                <dd>{formatDate(proof.paidOn)}</dd>
              </>
            )}
            {proof.reference && (
              <>
                <dt className="text-muted-foreground">N° de transaction</dt>
                <dd className="font-mono break-all">{proof.reference}</dd>
              </>
            )}
            {proof.note && (
              <>
                <dt className="text-muted-foreground">Remarque</dt>
                <dd className="break-words">{proof.note}</dd>
              </>
            )}
          </dl>
        </Card>

        {proof.duplicates.length > 0 && <DuplicateWarning duplicates={proof.duplicates} />}

        <Card className="gap-3 px-4 py-4">
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1 bg-success text-success-foreground hover:bg-success/90" onClick={onApprove}>
              <Check /> Approuver <Kbd className="hidden bg-success-foreground/20 text-success-foreground lg:inline-flex">A</Kbd>
            </Button>
            <Button variant="outline" className="flex-1" aria-expanded={rejecting} onClick={() => onRejectingChange(!rejecting)}>
              <X /> Refuser <Kbd className="hidden lg:inline-flex">R</Kbd>
            </Button>
          </div>
          {rejecting && <RejectForm onCancel={() => onRejectingChange(false)} onReject={onReject} />}
        </Card>
      </div>
    </div>
  );
}

function DuplicateWarning({ duplicates }: { duplicates: PendingProof["duplicates"] }) {
  return (
    <div role="alert" className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-medium">Reçu possiblement déjà utilisé</p>
        <ul className="text-xs">
          {duplicates.map((d) => (
            <li key={d.id}>
              Même image ou même n° : {d.studentEmail ?? "compte supprimé"}, {formatDate(d.createdAt)}, {DUPLICATE_STATUS[d.status] ?? d.status}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const DUPLICATE_STATUS: Record<string, string> = { PENDING: "en attente", APPROVED: "approuvé", REJECTED: "refusé" };

/** Reason chips ("Autre" needs a précision), focused when opened (R). */
function RejectForm({ onCancel, onReject }: { onCancel: () => void; onReject: (reason: Reason, details: string) => void }) {
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const firstChip = useRef<HTMLButtonElement>(null);
  const detailsRef = useRef<HTMLInputElement>(null);
  const detailsId = useId();
  const errorId = useId();

  useEffect(() => firstChip.current?.focus(), []);

  function submit() {
    if (!reason) return setError("Choisis un motif.");
    if (reason === "Autre" && !details.trim()) {
      setError("Précise le motif.");
      return detailsRef.current?.focus();
    }
    onReject(reason, details.trim());
  }

  return (
    <form
      className="grid gap-3 border-t pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Motif du refus</legend>
        <div className="flex flex-wrap gap-1.5">
          {REJECTION_REASONS.map((r, i) => (
            <Button
              key={r}
              ref={i === 0 ? firstChip : undefined}
              type="button"
              size="sm"
              variant={reason === r ? "default" : "outline"}
              aria-pressed={reason === r}
              className={cn("h-8 rounded-full", reason !== r && "bg-card")}
              onClick={() => {
                setReason(r);
                setError(null);
                if (r === "Autre") requestAnimationFrame(() => detailsRef.current?.focus());
              }}
            >
              {r === "Autre" ? "Autre…" : r}
            </Button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-1.5">
        <Label htmlFor={detailsId}>
          Précision envoyée à l&apos;étudiant{reason === "Autre" ? "" : " (facultatif)"}
        </Label>
        <Input
          id={detailsId}
          ref={detailsRef}
          value={details}
          maxLength={500}
          autoComplete="off"
          aria-invalid={error === "Précise le motif." || undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setDetails(e.target.value);
            setError(null);
          }}
        />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" variant="destructive">
          Confirmer le refus
        </Button>
      </div>
    </form>
  );
}
