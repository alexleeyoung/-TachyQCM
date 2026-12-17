"use client";

import { ArrowRight, Check, CircleCheck, Clock, Crown, GraduationCap, Sparkles, Store } from "lucide-react";

import Link from "next/link";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { LaunchPrice } from "@/components/subscription/LaunchPrice";
import { usePurchase } from "@/components/subscription/PurchaseProvider";
import { yearStyle } from "@/components/subscription/year-style";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { includedLabel } from "@/lib/faculty/labels";
import { facultyPath } from "@/lib/faculty/paths";
import { offerState, type OfferState } from "@/lib/faculty/visits";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { YearOffer } from "@/types/subscription";

const YEAR_FEATURES = ["Tous les examens de l'année", "Corrections et explications", "Statistiques par cours"];
const RESIDANAT_FEATURES = ["Résidanat + 1ère à 6ème année", "Corrections et explications", "Statistiques par cours"];

function OfferStatus({ year, state }: { year: YearOffer; state: OfferState }) {
  if (state === "residanat") {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-success">
        <Sparkles className="size-3.5" aria-hidden="true" /> Inclus dans ton Résidanat
      </p>
    );
  }
  if (state === "visit" && year.includedBy) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-success">
        <CircleCheck className="size-3.5 shrink-0" aria-hidden="true" /> {includedLabel(year.name, year.includedBy.facultyName)}
      </p>
    );
  }
  if (year.pendingProof) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-qcm">
        <Clock className="size-3.5" aria-hidden="true" /> Reçu en attente de vérification
      </p>
    );
  }
  if (year.duringTrial) {
    return (
      <p className="flex items-start gap-1.5 text-xs font-medium text-success text-pretty">
        <Sparkles className="mt-px size-3.5 shrink-0" aria-hidden="true" /> Ton abonnement commencera à la fin de ton essai : tu ne perds aucun jour
      </p>
    );
  }
  if (year.coverageEnd) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-success">
        <CircleCheck className="size-3.5" aria-hidden="true" /> Active jusqu&apos;au {formatDate(year.coverageEnd)}
      </p>
    );
  }
  return <p className="text-xs text-muted-foreground">Non activée</p>;
}

/** "Acheter une année": one offer card per study year; the button opens the payment drawer. */
export function YearOffers({ years, residanatActive }: { years: YearOffer[]; residanatActive: boolean }) {
  const { open } = usePurchase();
  const faculty = useFaculty();

  return (
    <Card id="years" className="scroll-mt-24 motion-safe:animate-rise-in">
      <CardHeader>
        <CardTitle>Acheter une année</CardTitle>
      </CardHeader>
      <CardContent>
        {years.length === 0 ? (
          <Empty className="border border-dashed py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Store />
              </EmptyMedia>
              <EmptyTitle>Les abonnements arrivent bientôt</EmptyTitle>
              <EmptyDescription>Reviens dans quelques jours pour activer ton année.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {years.map((year, index) => {
              const state = offerState(year, residanatActive);
              const style = yearStyle(index, year.unlocksAllYears);
              const Icon = year.unlocksAllYears ? Crown : GraduationCap;
              return (
                <li key={year.id} id={`year-${year.slug}`} className="scroll-mt-24">
                  <div
                    className={cn(
                      "flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-[box-shadow,transform] duration-200 md:hover:-translate-y-0.5 md:hover:shadow-card-hover",
                      year.unlocksAllYears && "border-warning/40",
                    )}
                  >
                    <div className={cn("flex items-center justify-between gap-3 bg-gradient-to-br to-transparent px-4 pt-4 pb-3", style.band)}>
                      <span className={cn("flex size-11 items-center justify-center rounded-2xl", style.chip)}>
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      {/* V5: no price for a level already open from another faculty */}
                      {state !== "visit" && (
                        <p className="text-right">
                          {year.launchLabel && (
                            <s className="block text-xs text-muted-foreground tabular-nums">
                              <span className="sr-only">Prix habituel </span>
                              {formatPrice(year.regularPriceDzd)}
                            </s>
                          )}
                          <span className="text-2xl font-bold tracking-tight tabular-nums">{formatPrice(year.priceDzd)}</span>
                          <span className="text-xs text-muted-foreground"> / an</span>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-3 p-4 pt-3">
                      <div className="grid gap-1.5">
                        <p className="font-semibold">
                          {year.name} <span className="font-normal text-muted-foreground">· {faculty.name}</span>
                        </p>
                        {year.launchLabel && state !== "visit" && <LaunchPrice label={year.launchLabel} />}
                      </div>
                      <ul className="grid gap-1.5">
                        {(year.unlocksAllYears ? RESIDANAT_FEATURES : YEAR_FEATURES).map((feature) => (
                          <li key={feature} className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Check className="size-4 shrink-0 text-success" aria-hidden="true" /> {feature}
                          </li>
                        ))}
                      </ul>
                      <OfferStatus year={year} state={state} />
                      {state === "visit" && year.includedBy && (
                        <Button asChild variant="outline" className="mt-auto w-full">
                          <Link href={`${facultyPath(year.includedBy.facultySlug, "/subscription")}?year=${year.includedBy.levelSlug}#year-${year.includedBy.levelSlug}`}>
                            Gérer à {year.includedBy.facultyName} <ArrowRight />
                          </Link>
                        </Button>
                      )}
                      {(state === "active" || state === "buy") && (
                        <Button
                          variant={year.coverageEnd && !year.duringTrial ? "outline" : "default"}
                          className="mt-auto w-full"
                          onClick={() => open(year.id)}
                        >
                          {year.coverageEnd && !year.duringTrial ? "Renouveler" : "Acheter"} <ArrowRight />
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
