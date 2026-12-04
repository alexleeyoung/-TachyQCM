"use client";

import { Check, ExternalLink, ImageIcon, TriangleAlert, X } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { approveProofAction, proofImageUrlAction, rejectProofAction } from "@/actions/admin-payments";
import { FormAlert } from "@/components/auth/FormAlert";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatPrice } from "@/lib/format";
import { REJECTION_REASONS } from "@/lib/subscriptions/receipts";
import type { PendingProof } from "@/types/subscription";

export function ProofReviewCard({ proof }: { proof: PendingProof }) {
  const [approveState, approve] = useActionState(approveProofAction, {});
  const [rejectState, reject] = useActionState(rejectProofAction, {});
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loadingImage, startLoadingImage] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const priceChanged = proof.amountDzd !== proof.currentPriceDzd;

  useEffect(() => {
    const message = approveState.message ?? rejectState.message;
    if (message) toast.success(message);
  }, [approveState, rejectState]);

  function showImage() {
    startLoadingImage(async () => {
      const url = await proofImageUrlAction(proof.id);
      if (url) setImageUrl(url);
      else toast.error("Image indisponible.");
    });
  }

  return (
    <Card>
      <CardContent className="grid gap-4 md:grid-cols-[1fr_280px]">
        <div className="grid content-start gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{proof.studentName ?? "Compte supprimé"}</p>
            <span className="text-sm text-muted-foreground">{proof.studentEmail}</span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Année · Faculté</dt>
            <dd>{proof.yearName}</dd>
            <dt className="text-muted-foreground">Montant attendu</dt>
            <dd>
              {formatPrice(proof.amountDzd)}
              {priceChanged && (
                <span className="text-muted-foreground"> (prix actuel {formatPrice(proof.currentPriceDzd)})</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Envoyé le</dt>
            <dd>{formatDate(proof.createdAt)}</dd>
            {proof.paidOn && (
              <>
                <dt className="text-muted-foreground">Payé le</dt>
                <dd>{formatDate(proof.paidOn)}</dd>
              </>
            )}
            {proof.reference && (
              <>
                <dt className="text-muted-foreground">N° de transaction</dt>
                <dd className="font-mono">{proof.reference}</dd>
              </>
            )}
            {proof.note && (
              <>
                <dt className="text-muted-foreground">Remarque</dt>
                <dd>{proof.note}</dd>
              </>
            )}
          </dl>

          {proof.duplicates.length > 0 && (
            <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">Reçu possiblement déjà utilisé</p>
                <ul className="text-xs">
                  {proof.duplicates.map((d) => (
                    <li key={d.id}>
                      Même image ou même n° : {d.studentEmail ?? "compte supprimé"}, {formatDate(d.createdAt)}, {d.status.toLowerCase()}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <FormAlert error={approveState.error ?? rejectState.error} />

          <div className="flex flex-wrap gap-2">
            <form action={approve}>
              <input type="hidden" name="proofId" value={proof.id} />
              <SubmitButton className="bg-emerald-600 text-white hover:bg-emerald-700">
                <Check /> Approuver
              </SubmitButton>
            </form>
            <Button variant="outline" onClick={() => setRejecting((v) => !v)} aria-expanded={rejecting}>
              <X /> Refuser
            </Button>
          </div>

          {rejecting && (
            <form action={reject} className="grid gap-3 rounded-lg border p-3">
              <input type="hidden" name="proofId" value={proof.id} />
              <div className="grid gap-1.5">
                <Label htmlFor={`reason-${proof.id}`}>Motif</Label>
                <select
                  id={`reason-${proof.id}`}
                  name="reason"
                  defaultValue=""
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  aria-invalid={rejectState.fieldErrors?.reason ? true : undefined}
                >
                  <option value="" disabled>
                    Choisir un motif…
                  </option>
                  {REJECTION_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {rejectState.fieldErrors?.reason && (
                  <p className="text-xs text-destructive">{rejectState.fieldErrors.reason[0]}</p>
                )}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`details-${proof.id}`}>Précision (envoyée à l&apos;étudiant)</Label>
                <Input id={`details-${proof.id}`} name="details" autoComplete="off" />
                {rejectState.fieldErrors?.details && (
                  <p className="text-xs text-destructive">{rejectState.fieldErrors.details[0]}</p>
                )}
              </div>
              <SubmitButton variant="destructive">Confirmer le refus</SubmitButton>
            </form>
          )}
        </div>

        <div className="grid content-start gap-2">
          {imageUrl ? (
            <>
              <a href={imageUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived presigned URL, not optimizable */}
                <img src={imageUrl} alt={`Reçu de ${proof.studentName ?? "l'étudiant"}`} className="max-h-96 w-full object-contain" />
              </a>
              <a href={imageUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline">
                <ExternalLink className="size-3" /> Ouvrir en grand (lien valable 5 min)
              </a>
            </>
          ) : proof.hasImage ? (
            <Button variant="outline" className="h-40 w-full flex-col gap-2" onClick={showImage} loading={loadingImage}>
              <ImageIcon className="size-6" /> Voir le reçu
            </Button>
          ) : (
            <Badge variant="secondary">Image supprimée</Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
