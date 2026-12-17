"use client";

import { ArrowRight, Sparkles } from "lucide-react";

import { useShellData } from "@/components/layout/DashboardShellProvider";
import { useTrialPopup } from "@/components/trial/TrialPopupProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Subscription page, above the offers: "Essaie gratuitement pendant 3 jours" for eligible students. */
export function TrialOfferCard() {
  const { trial } = useShellData();
  const { open } = useTrialPopup();
  if (trial?.kind !== "welcome" || trial.offers.length === 0) return null;
  const days = `${trial.days} jour${trial.days > 1 ? "s" : ""}`;

  return (
    <Card className="border-primary/40 bg-accent-soft/40 motion-safe:animate-rise-in">
      <CardContent className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground" aria-hidden="true">
          <Sparkles className="size-5" />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="font-semibold">Essaie gratuitement pendant {days}</p>
          <p className="text-sm text-muted-foreground text-pretty">
            Toutes les annales d&apos;une année, sans carte et sans engagement. Tes sessions sont gardées si tu t&apos;abonnes ensuite.
          </p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => open("level")}>
          Choisir mon année <ArrowRight />
        </Button>
      </CardContent>
    </Card>
  );
}
