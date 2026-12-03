"use client";

import {
  Banknote,
  Camera,
  Clock,
  CreditCard,
  ImageUp,
  Images,
  Landmark,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sun,
  Trash2,
  ScanLine,
  type LucideIcon,
} from "lucide-react";
import { useActionState, useEffect, useState, useTransition, type DragEvent, type SubmitEvent } from "react";

import { submitProofAction } from "@/actions/subscription";
import { FormAlert } from "@/components/auth/FormAlert";
import { PaymentDetailsCard } from "@/components/subscription/PaymentDetailsCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { RECEIPT_REVIEW_DELAY } from "@/lib/constants/payment";
import { formatPrice } from "@/lib/format";
import { compressImage } from "@/lib/subscriptions/compress-image";
import { cn } from "@/lib/utils";

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

function Step({ index, icon: Icon, title, last, children }: { index: number; icon: LucideIcon; title: string; last?: boolean; children: React.ReactNode }) {
  return (
    <li className="relative flex gap-3">
      {!last && <span className="absolute top-10 bottom-0 left-[19px] w-px bg-border" aria-hidden="true" />}
      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary ring-4 ring-background">
        <Icon className="size-5" aria-hidden="true" />
        <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
          {index}
        </span>
      </span>
      <div className="grid min-w-0 flex-1 gap-3 pb-6">
        <p className="pt-2 font-semibold">{title}</p>
        {children}
      </div>
    </li>
  );
}

interface ReceiptUploadFormProps {
  facultyYearId: string;
  priceDzd: number;
  /** null = upload allowed; otherwise the reason it isn't. */
  blockedReason: string | null;
  showPaymentDetails: boolean;
  isMobile: boolean;
  onSent: () => void;
}

/** The whole receipt flow of the drawer: scrollable body + sticky footer with the submit button. */
export function ReceiptUploadForm({ facultyYearId, priceDzd, blockedReason, showPaymentDetails, isMobile, onSent }: ReceiptUploadFormProps) {
  const [state, action, sending] = useActionState(submitProofAction, {});
  const [compressing, startCompressing] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showNote, setShowNote] = useState(Boolean(state.values?.note));
  const receiptError = state.fieldErrors?.receipt?.[0];

  useEffect(() => {
    if (state.message) onSent();
  }, [state, onSent]);

  // Free the preview's object URL when it changes or the drawer closes
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  function pick(original: File | undefined) {
    if (!original) return;
    startCompressing(async () => {
      const compressed = await compressImage(original);
      setFile(compressed);
      setPreview(URL.createObjectURL(compressed));
    });
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files[0]);
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (file) formData.set("receipt", file);
    startCompressing(() => action(formData));
  }

  const busyLabel = compressing && !sending ? "Compression…" : sending ? "Envoi…" : null;

  return (
    <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <input type="hidden" name="facultyYearId" value={facultyYearId} />

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6">
        <div className="grid min-w-0 gap-6">
          {/* 1. Method */}
          <RadioGroup defaultValue="receipt" aria-label="Moyen de paiement" className="grid gap-2">
            <FieldLabel htmlFor="method-receipt" className="w-full">
              <Field orientation="horizontal" className="rounded-xl">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Landmark className="size-4" aria-hidden="true" />
                </span>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-sm font-medium">Reçu CCP / BaridiMob</span>
                  <FieldDescription className="text-xs">Paie à la poste ou avec BaridiMob, puis envoie la photo du reçu.</FieldDescription>
                </div>
                <RadioGroupItem value="receipt" id="method-receipt" />
              </Field>
            </FieldLabel>
            <FieldLabel htmlFor="method-online" className="w-full">
              <Field orientation="horizontal" data-disabled className="rounded-xl">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <CreditCard className="size-4" aria-hidden="true" />
                </span>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    Paiement en ligne <Badge variant="secondary">Bientôt</Badge>
                  </span>
                  <FieldDescription className="text-xs">Carte EDAHABIA ou CIB.</FieldDescription>
                </div>
                <RadioGroupItem value="online" id="method-online" disabled aria-label="Paiement en ligne (bientôt disponible)" />
              </Field>
            </FieldLabel>
          </RadioGroup>

          {/* 2. Steps */}
          <ol className="grid">
            <Step index={1} icon={Banknote} title="Paie le montant exact">
              <p className="w-fit rounded-xl bg-primary/10 px-3 py-1.5 text-2xl font-bold tracking-tight text-primary tabular-nums">
                {formatPrice(priceDzd)}
              </p>
              {showPaymentDetails && <PaymentDetailsCard />}
            </Step>

            <Step index={2} icon={Camera} title="Prends le reçu en photo">
              <ul className="grid gap-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <ScanLine className="size-4 shrink-0" aria-hidden="true" /> Le reçu entier, sans le couper
                </li>
                <li className="flex items-center gap-2">
                  <Sun className="size-4 shrink-0" aria-hidden="true" /> Une bonne lumière, sans reflet
                </li>
                <li className="flex items-center gap-2">
                  <Banknote className="size-4 shrink-0" aria-hidden="true" /> Montant et date bien lisibles
                </li>
              </ul>
            </Step>

            <Step index={3} icon={Send} title="Envoie-le ici" last>
              {blockedReason ? (
                <p className="rounded-xl bg-muted px-3 py-2.5 text-sm text-muted-foreground">{blockedReason}</p>
              ) : (
                <>
                  <FormAlert error={state.error} />
                  <Field data-invalid={receiptError ? true : undefined}>
                    <FieldLabel className="sr-only">Photo du reçu</FieldLabel>
                    {preview && file ? (
                      <div className="grid gap-2 rounded-xl border p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview, not optimizable */}
                        <img src={preview} alt="Aperçu du reçu" className="max-h-64 w-full rounded-lg object-contain" />
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <span className="text-xs text-muted-foreground">Photo prête · {formatSize(file.size)}</span>
                          <div className="flex gap-1">
                            <Button type="button" variant="ghost" size="sm" asChild>
                              <label htmlFor="receipt-gallery" className="cursor-pointer">
                                <RefreshCw /> Changer
                              </label>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setFile(null);
                                setPreview(null);
                              }}
                            >
                              <Trash2 /> Retirer
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : isMobile ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button type="button" variant="outline" className="h-20 flex-col gap-1.5" asChild>
                          <label htmlFor="receipt-camera" className="cursor-pointer">
                            <Camera className="size-5" /> Prendre une photo
                          </label>
                        </Button>
                        <Button type="button" variant="outline" className="h-20 flex-col gap-1.5" asChild>
                          <label htmlFor="receipt-gallery" className="cursor-pointer">
                            <Images className="size-5" /> Galerie
                          </label>
                        </Button>
                      </div>
                    ) : (
                      <label
                        htmlFor="receipt-gallery"
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={onDrop}
                        className={cn(
                          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-muted/40 px-4 py-8 text-center transition-colors hover:bg-muted",
                          dragging && "border-primary bg-primary/5",
                        )}
                      >
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <ImageUp className="size-6" aria-hidden="true" />
                        </span>
                        <span className="text-sm font-medium">Glisse la photo ici ou clique pour la choisir</span>
                        <span className="text-xs text-muted-foreground">JPEG, PNG ou WebP · 4 Mo max</span>
                      </label>
                    )}
                    <input id="receipt-camera" type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => pick(e.target.files?.[0])} />
                    <input
                      id="receipt-gallery"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      className="sr-only"
                      aria-label="Choisir la photo du reçu"
                      onChange={(e) => pick(e.target.files?.[0])}
                    />
                    <FieldError>{receiptError}</FieldError>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="paidOn">Date du paiement (optionnel)</FieldLabel>
                    <Input id="paidOn" name="paidOn" type="date" defaultValue={state.values?.paidOn} className="w-full sm:w-56" />
                    <FieldError>{state.fieldErrors?.paidOn?.[0]}</FieldError>
                  </Field>

                  {showNote ? (
                    <Field>
                      <FieldLabel htmlFor="note">Remarque (optionnel)</FieldLabel>
                      <Input id="note" name="note" autoComplete="off" defaultValue={state.values?.note} />
                      <FieldError>{state.fieldErrors?.note?.[0]}</FieldError>
                    </Field>
                  ) : (
                    <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setShowNote(true)}>
                      <MessageSquarePlus /> Ajouter une remarque
                    </Button>
                  )}
                </>
              )}
            </Step>
          </ol>

          <div className="grid gap-1.5 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
            <p className="flex items-center gap-2">
              <Lock className="size-3.5 shrink-0" aria-hidden="true" /> Ta photo reste privée : seule l&apos;équipe TachyQCM la voit.
            </p>
            <p className="flex items-center gap-2">
              <Clock className="size-3.5 shrink-0" aria-hidden="true" /> Vérification {RECEIPT_REVIEW_DELAY}, tu recevras un email.
            </p>
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:px-6">
        <Button type="submit" className="h-11 w-full" loading={busyLabel !== null} disabled={Boolean(blockedReason) || !file}>
          {busyLabel ?? (
            <>
              <Send /> Envoyer le reçu
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
