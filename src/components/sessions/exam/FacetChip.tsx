"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface FacetChipProps {
  pressed: boolean;
  onClick: () => void;
  /** Exams it would show under the other filters; null while unknown (progress loading); left out = no count. */
  count?: number | null;
  /** Screen-reader word after the count. */
  unit?: string;
  className?: string;
  children: ReactNode;
}

/** Multi-select filter chip with its faceted count. At 0 it is dimmed but stays clickable. */
export function FacetChip({ pressed, onClick, count, unit = "examens", className, children }: FacetChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        // relative: keeps the sr-only count inside a scrolling row (else it widens the page)
        "relative inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,opacity] duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        pressed && "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15",
        count === 0 && !pressed && "opacity-50 hover:opacity-80",
        className,
      )}
    >
      {pressed && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
      {children}
      {count === undefined ? null : count === null ? (
        <span className="size-1.5 rounded-full bg-muted-foreground/50 motion-safe:animate-pulse" aria-hidden="true" />
      ) : (
        <span className={cn("text-xs tabular-nums", pressed ? "text-primary/80" : "text-muted-foreground")}>
          {count}
          <span className="sr-only"> {unit}</span>
        </span>
      )}
    </button>
  );
}
