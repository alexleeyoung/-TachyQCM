"use client";

import { CalendarPlus, Clock, Crown, CreditCard, Landmark } from "lucide-react";
import { useCallback, useState } from "react";

import { CopyButton } from "@/components/subscription/CopyButton";
import { ReceiptUploadForm } from "@/components/subscription/ReceiptUploadForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { PAYMENT_DETAILS, RECEIPT_REVIEW_DELAY } from "@/lib/constants/payment";
import { formatDate, formatPrice } from "@/lib/format";
import { addOneYear } from "@/lib/subscriptions/renewal";
import type { YearOffer } from "@/types/subscription";

interface YearOffersProps {
  years: YearOffer[];
  residanatActive: boolean;
  canUpload: boolean;
  uploadAvailable: boolean;
  showPaymentDetails: boolean;
}

/** "Acheter une année": one card per study year; a card opens the payment sheet. */
export function YearOffers({ years, residanatActive, canUpload, uploadAvailable, showPaymentDetails }: YearOffersProps) {
  const [selected, setSelected] = useState<YearOffer | null>(null);
  const isMobile = useIsMobile();
  const close = useCallback(() => setSelected(null), []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Acheter une année</CardTitle>
      </CardHeader>
      <CardContent>
        {years.length === 0 ? (
          <p className="text-sm text-muted-foreground">Les abonnements seront bientôt disponibles.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {years.map((year) => {
              const included = residanatActive && !year.unlocksAllYears;
              return (
                <li key={year.id} id={`year-${year.slug}`} className="scroll-mt-24">
                  <div className="flex h-full flex-col gap-3 rounded-xl border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex items-center gap-1.5 font-medium">
                        {year.unlocksAllYears && <Crown className="size-4 text-amber-500" aria-hidden="true" />}
                        {year.name}
                      </p>
                      <p className="text-sm font-semibold whitespace-nowrap">{formatPrice(year.priceDzd)}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {year.unlocksAllYears ? "Résidanat + toutes les années (1ère à 6ème), 1 an" : "Tous les examens de l'année, 1 an"}
                    </p>
                    <p className="text-xs">
                      {included ? (
                        <span className="text-emerald-700 dark:text-emerald-400">Inclus dans ton Résidanat</span>
                      ) : year.coverageEnd ? (
                        <span className="text-emerald-700 dark:text-emerald-400">Active jusqu&apos;au {formatDate(year.coverageEnd)}</span>
                      ) : (
                        <span className="text-muted-foreground">Non activée</span>
                      )}
                    </p>
                    {year.pendingProof && (
                      <Badge variant="outline" className="w-fit border-qcm/30 bg-qcm/10 text-qcm">
                        <Clock /> Reçu en attente
                      </Badge>
                    )}
                    {!included && (
                      <Button variant={year.coverageEnd ? "outline" : "default"} className="mt-auto w-full" onClick={() => setSelected(year)}>
                        {year.coverageEnd ? "Renouveler" : "Acheter"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Sheet open={selected !== null} onOpenChange={(open) => !open && close()}>
        <SheetContent side={isMobile ? "bottom" : "right"} className="max-h-[90svh] overflow-y-auto sm:max-w-md">
          {selected && (
            <BuyYearContent
              year={selected}
              canUpload={canUpload}
              uploadAvailable={uploadAvailable}
              showPaymentDetails={showPaymentDetails}
              onSent={close}
            />
          )}
        </SheetContent>
      </Sheet>
    </Card>
  );
}

function BuyYearContent({
  year,
  canUpload,
  uploadAvailable,
  showPaymentDetails,
  onSent,
}: {
  year: YearOffer;
  canUpload: boolean;
  uploadAvailable: boolean;
  showPaymentDetails: boolean;
  onSent: () => void;
}) {
  const newEnd = year.coverageEnd ? addOneYear(new Date(year.coverageEnd)).toISOString() : null;

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {year.coverageEnd ? "Renouveler" : "Acheter"} {year.name}
        </SheetTitle>
        <SheetDescription>
          {formatPrice(year.priceDzd)} · 1 an
          {newEnd && ` · prolonge jusqu'au ${formatDate(newEnd)}`}
        </SheetDescription>
      </SheetHeader>

      <div className="grid gap-5 px-4 pb-6">
        <section className="grid gap-3 rounded-xl border p-4" aria-labelledby="receipt-title">
          <h3 id="receipt-title" className="flex items-center gap-2 font-medium">
            <Landmark className="size-4 text-primary" aria-hidden="true" /> Reçu CCP / BaridiMob
          </h3>
          <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
            <li>
              Paie <span className="font-medium text-foreground">{formatPrice(year.priceDzd)}</span> à la poste ou avec BaridiMob.
            </li>
            <li>Prends le reçu en photo (ou une capture BaridiMob).</li>
            <li>Envoie-le ici : on vérifie {RECEIPT_REVIEW_DELAY}.</li>
          </ol>

          {showPaymentDetails && <PaymentDetails />}

          {!canUpload ? (
            <p className="text-sm text-muted-foreground">Confirme ton email pour envoyer un reçu.</p>
          ) : !uploadAvailable ? (
            <p className="text-sm text-muted-foreground">Envoi de reçu indisponible pour le moment. Réessaie plus tard.</p>
          ) : year.pendingProof ? (
            <p className="text-sm text-muted-foreground">Tu as déjà un reçu en attente pour cette année.</p>
          ) : (
            <ReceiptUploadForm studyYearId={year.id} onSent={onSent} />
          )}
        </section>

        <section className="grid gap-2 rounded-xl border border-dashed p-4 opacity-70" aria-labelledby="online-title">
          <h3 id="online-title" className="flex items-center gap-2 font-medium">
            <CreditCard className="size-4" aria-hidden="true" /> Paiement en ligne
            <Badge variant="secondary">Bientôt</Badge>
          </h3>
          <p className="text-sm text-muted-foreground">Carte EDAHABIA ou CIB.</p>
          <Button disabled variant="outline" className="w-full">
            <CalendarPlus /> Payer en ligne (bientôt)
          </Button>
        </section>
      </div>
    </>
  );
}

function PaymentDetails() {
  const rows = [
    { label: "Titulaire", value: PAYMENT_DETAILS.accountHolder },
    { label: "CCP", value: `${PAYMENT_DETAILS.ccpNumber} clé ${PAYMENT_DETAILS.ccpKey}` },
    { label: "RIP (BaridiMob)", value: PAYMENT_DETAILS.rip },
  ];
  return (
    <div className="grid gap-1 rounded-lg bg-muted/50 p-3">
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground uppercase">
        Où payer
        {PAYMENT_DETAILS.isExample && (
          <Badge variant="outline" className="normal-case">
            Exemple – coordonnées officielles bientôt
          </Badge>
        )}
      </p>
      <dl className="grid gap-0.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-2">
            <dt className="w-28 shrink-0 text-xs text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0 flex-1 truncate font-mono text-sm">{row.value}</dd>
            <CopyButton value={row.value} label={row.label} />
          </div>
        ))}
      </dl>
    </div>
  );
}
