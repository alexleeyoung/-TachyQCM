"use client";

import { GraduationCap } from "lucide-react";

import { yearStyle } from "@/components/subscription/year-style";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import type { TrialOffer } from "@/types/trial";

interface TrialLevelStepProps {
  offers: TrialOffer[];
  value: string;
  onChange: (facultyYearId: string) => void;
  disabled: boolean;
}

/** "Choisis ton année": one radio card per level on sale in this faculty (1st to 6th year: no Résidanat trial). */
export function TrialLevelStep({ offers, value, onChange, disabled }: TrialLevelStepProps) {
  const elsewhere = offers.find((o) => o.facultyYearId === value)?.openElsewhere ?? offers.some((o) => o.openElsewhere);
  return (
    <div className="grid gap-2">
      <RadioGroup value={value} onValueChange={onChange} disabled={disabled} aria-label="Année de ton essai" className="gap-1.5 sm:gap-2">
        {offers.map((offer, index) => {
          const style = yearStyle(index, false);
          const id = `trial-level-${offer.facultyYearId}`;
          return (
            <label
              key={offer.facultyYearId}
              htmlFor={id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2 transition-colors duration-150 hover:bg-accent/50 sm:py-3",
                "has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent-soft/60",
                disabled && "cursor-not-allowed opacity-70",
              )}
            >
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-10 sm:rounded-xl", style.chip)}>
                <GraduationCap className="size-4 sm:size-5" aria-hidden="true" />
              </span>
              <span className="grid min-w-0 flex-1 text-left">
                <span className="font-semibold">{offer.name}</span>
              </span>
              <RadioGroupItem id={id} value={offer.facultyYearId} />
            </label>
          );
        })}
      </RadioGroup>
      {elsewhere && <p className="text-center text-xs text-muted-foreground">Ton année sera aussi ouverte dans les autres facultés.</p>}
    </div>
  );
}
