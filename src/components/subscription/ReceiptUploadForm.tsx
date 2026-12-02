"use client";

import { ImageUp } from "lucide-react";
import { useActionState, useEffect, useState, useTransition, type SubmitEvent } from "react";
import { toast } from "sonner";

import { submitProofAction } from "@/actions/subscription";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { compressImage } from "@/lib/subscriptions/compress-image";

/** Photo of the Algérie Poste / BaridiMob receipt + optional reference, date and note. */
export function ReceiptUploadForm({ studyYearId, onSent }: { studyYearId: string; onSent: () => void }) {
  const [state, action, pending] = useActionState(submitProofAction, {});
  const [compressing, startCompressing] = useTransition();
  const [preview, setPreview] = useState<string | null>(null);
  const busy = pending || compressing;
  const receiptError = state.fieldErrors?.receipt?.[0];

  useEffect(() => {
    if (!state.message) return;
    toast.success(state.message);
    onSent();
  }, [state, onSent]);

  // Free the preview's object URL when it changes or the form closes
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startCompressing(async () => {
      const file = formData.get("receipt");
      if (file instanceof File && file.size > 0) formData.set("receipt", await compressImage(file));
      // After an await, the action must be dispatched in a new transition
      startCompressing(() => action(formData));
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert error={state.error} />
      <input type="hidden" name="studyYearId" value={studyYearId} />

      <div className="grid gap-1.5">
        <Label htmlFor="receipt">Photo du reçu</Label>
        <label
          htmlFor="receipt"
          className="flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed bg-muted/40 p-4 text-center text-sm text-muted-foreground transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL preview, not optimizable
            <img src={preview} alt="Aperçu du reçu" className="max-h-56 rounded-lg object-contain" />
          ) : (
            <>
              <ImageUp className="size-6" aria-hidden="true" />
              <span>Prends le reçu en photo ou choisis une image</span>
            </>
          )}
          <span className="text-xs font-medium text-primary">{preview ? "Changer la photo" : "Choisir une photo"}</span>
          <input
            id="receipt"
            name="receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="sr-only"
            aria-invalid={receiptError ? true : undefined}
            aria-describedby={receiptError ? "receipt-error" : undefined}
            onChange={(e) => {
              const file = e.target.files?.[0];
              setPreview(file ? URL.createObjectURL(file) : null);
            }}
          />
        </label>
        {receiptError && (
          <p id="receipt-error" className="text-xs text-destructive">
            {receiptError}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="reference"
          label="N° de transaction (optionnel)"
          autoComplete="off"
          defaultValue={state.values?.reference}
          errors={state.fieldErrors?.reference}
        />
        <FormField
          name="paidOn"
          label="Date du paiement (optionnel)"
          type="date"
          defaultValue={state.values?.paidOn}
          errors={state.fieldErrors?.paidOn}
        />
      </div>
      <FormField
        name="note"
        label="Remarque (optionnel)"
        autoComplete="off"
        defaultValue={state.values?.note}
        errors={state.fieldErrors?.note}
      />

      <Button type="submit" loading={busy} className="h-10 w-full">
        Envoyer le reçu
      </Button>
    </form>
  );
}
