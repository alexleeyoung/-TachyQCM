"use client";

import { CircleCheck, Crown, GraduationCap, ListChecks, X } from "lucide-react";
import { createContext, use, useCallback, useState } from "react";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { LaunchPrice } from "@/components/subscription/LaunchPrice";
import { ReceiptUploadForm } from "@/components/subscription/ReceiptUploadForm";
import { yearStyle } from "@/components/subscription/year-style";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { RECEIPT_REVIEW_DELAY } from "@/lib/constants/payment";
import { formatDate, formatPrice } from "@/lib/format";
import { addOneYear } from "@/lib/subscriptions/renewal";
import { cn } from "@/lib/utils";
import type { YearOffer } from "@/types/subscription";

interface PurchaseContextValue {
  open: (yearId: string) => void;
}

const PurchaseContext = createContext<PurchaseContextValue | null>(null);

/** Opens the payment drawer for a study year (offer cards, "Renvoyer un reçu"). */
export function usePurchase(): PurchaseContextValue {
  const value = use(PurchaseContext);
  if (!value) throw new Error("usePurchase must be used inside <PurchaseProvider>");
  return value;
}

interface PurchaseProviderProps {
  years: YearOffer[];
  canUpload: boolean;
  uploadAvailable: boolean;
  showPaymentDetails: boolean;
  /** `?buy=<facultyYearId>` (the trial's "Activer mon abonnement"): the drawer opens on that year. */
  initialYearId?: string | null;
  children: React.ReactNode;
}

/** Drops `?buy=` once the drawer closes, so a reload doesn't open it again. */
function forgetBuyParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("buy")) return;
  url.searchParams.delete("buy");
  window.history.replaceState(window.history.state, "", url);
}

export function PurchaseProvider({ years, canUpload, uploadAvailable, showPaymentDetails, initialYearId = null, children }: PurchaseProviderProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialYearId);
  const isMobile = useIsMobile();
  // A level already open by a visit is never bought here (V5; the server refuses it too)
  const index = years.findIndex((y) => y.id === selectedId && !y.includedBy);
  const year = index >= 0 ? years[index] : null;
  const close = () => {
    setSelectedId(null);
    forgetBuyParam();
  };
  const onOpenChange = (open: boolean) => !open && close();

  const content = year && (
    // Keyed by year: switching years (or reopening) starts a fresh form
    <PaymentContent
      key={year.id}
      year={year}
      index={index}
      canUpload={canUpload}
      uploadAvailable={uploadAvailable}
      showPaymentDetails={showPaymentDetails}
      isMobile={isMobile}
      onClose={close}
    />
  );

  return (
    <PurchaseContext value={{ open: setSelectedId }}>
      {children}
      {isMobile ? (
        <Drawer open={year !== null} onOpenChange={onOpenChange}>
          <DrawerContent className="h-[100dvh] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[100dvh] data-[vaul-drawer-direction=bottom]:rounded-t-2xl">
            {content}
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={year !== null} onOpenChange={onOpenChange}>
          <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-lg">
            {content}
          </SheetContent>
        </Sheet>
      )}
    </PurchaseContext>
  );
}

interface PaymentContentProps {
  year: YearOffer;
  index: number;
  canUpload: boolean;
  uploadAvailable: boolean;
  showPaymentDetails: boolean;
  isMobile: boolean;
  onClose: () => void;
}

function PaymentContent({ year, index, canUpload, uploadAvailable, showPaymentDetails, isMobile, onClose }: PaymentContentProps) {
  const [sent, setSent] = useState(false);
  const onSent = useCallback(() => setSent(true), []);
  const style = yearStyle(index, year.unlocksAllYears);
  const Icon = year.unlocksAllYears ? Crown : GraduationCap;
  const Title = isMobile ? DrawerTitle : SheetTitle;
  const Description = isMobile ? DrawerDescription : SheetDescription;
  const faculty = useFaculty();
  const newEnd = year.coverageEnd ? formatDate(addOneYear(new Date(year.coverageEnd)).toISOString()) : null;

  const blockedReason = !canUpload
    ? "Confirme ton email pour envoyer un reçu."
    : !uploadAvailable
      ? "Envoi de reçu indisponible pour le moment. Réessaie plus tard."
      : year.pendingProof
        ? "Tu as déjà un reçu en attente pour cette année."
        : null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {/* Sticky header */}
      <div className={cn("relative shrink-0 border-b bg-gradient-to-b to-transparent px-4 pt-4 pb-4 sm:px-6 sm:pt-6", style.band)}>
        <div className="flex items-start gap-3">
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl", style.chip)}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <Title className="text-lg font-semibold">
              {year.coverageEnd && !year.duringTrial ? "Renouveler" : "Acheter"} {year.name} · {faculty.name}
            </Title>
            <Description className="text-sm text-muted-foreground">
              {year.launchLabel && (
                <s className="mr-1 tabular-nums">
                  <span className="sr-only">Prix habituel </span>
                  {formatPrice(year.regularPriceDzd)}
                </s>
              )}
              {formatPrice(year.priceDzd)} · 1 an{newEnd && ` · prolonge jusqu'au ${newEnd}`}
            </Description>
            {year.launchLabel && <LaunchPrice label={year.launchLabel} className="mt-1.5" />}
          </div>
          <Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0" onClick={onClose} aria-label="Fermer">
            <X />
          </Button>
        </div>
      </div>

      {sent ? (
        <SuccessView yearName={year.name} onClose={onClose} />
      ) : (
        <ReceiptUploadForm
          facultyYearId={year.id}
          priceDzd={year.priceDzd}
          blockedReason={blockedReason}
          showPaymentDetails={showPaymentDetails}
          isMobile={isMobile}
          onSent={onSent}
        />
      )}
    </div>
  );
}

function SuccessView({ yearName, onClose }: { yearName: string; onClose: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 py-10 text-center" role="status">
      <span className="flex size-20 items-center justify-center rounded-full bg-success-soft text-success motion-safe:animate-pop-in">
        <CircleCheck className="size-10" aria-hidden="true" />
      </span>
      <div className="grid gap-1">
        <p className="text-xl font-bold">Reçu envoyé !</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          On vérifie ton paiement pour {yearName} {RECEIPT_REVIEW_DELAY}. Tu recevras un email dès que c&apos;est fait.
        </p>
      </div>
      <div className="mt-2 flex w-full max-w-xs flex-col gap-2">
        <Button asChild>
          <a href="#requests" onClick={onClose}>
            <ListChecks /> Voir mes demandes
          </a>
        </Button>
        <Button variant="outline" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </div>
  );
}
