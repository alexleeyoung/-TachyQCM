"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ConfidenceLevel } from "@/types/player";

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  SURE: "Sûr·e",
  UNSURE: "Hésitant·e",
  GUESS: "Au hasard",
};

/** Optional, one tap, never blocking. */
export function ConfidencePicker({
  value,
  onChange,
}: {
  value: ConfidenceLevel | null;
  onChange: (level: ConfidenceLevel | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 motion-safe:animate-rise-in">
      <span className="text-xs text-muted-foreground">Ta confiance</span>
      <ToggleGroup
        type="single"
        value={value ?? ""}
        onValueChange={(v) => onChange(v ? (v as ConfidenceLevel) : null)}
        aria-label="Ta confiance dans cette réponse"
        className="gap-1"
      >
        {(Object.keys(CONFIDENCE_LABELS) as ConfidenceLevel[]).map((level) => (
          <ToggleGroupItem
            key={level}
            value={level}
            className="h-7 rounded-full border bg-background px-3 text-xs data-[state=on]:border-primary/50 data-[state=on]:bg-primary/8 dark:bg-input/20"
          >
            {CONFIDENCE_LABELS[level]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
