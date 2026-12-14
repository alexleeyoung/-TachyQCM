"use client";

import { ArrowUp } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface UpvoteButtonProps {
  count: number;
  voted: boolean;
  /** Own comment: no vote. */
  own: boolean;
  onToggle: () => void;
}

/** "10 ⓤ": the count, then an arrow in a circle, filled once voted. */
export function UpvoteButton({ count, voted, own, onToggle }: UpvoteButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button gets no pointer events: the span carries the tooltip */}
        <span tabIndex={own ? 0 : -1} className="inline-flex shrink-0 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <button
            type="button"
            aria-pressed={voted}
            aria-label={`Up, ${count} vote${count > 1 ? "s" : ""}`}
            disabled={own}
            onClick={onToggle}
            className={cn(
              "group inline-flex h-8 items-center gap-1.5 rounded-full pr-0.5 pl-1.5 text-[15px] font-bold tabular-nums outline-none transition-colors",
              "focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
              voted ? "text-primary" : "text-foreground",
            )}
          >
            {count}
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border-[1.5px] transition-colors",
                voted
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-muted-foreground/70 text-muted-foreground group-enabled:group-hover:border-primary group-enabled:group-hover:text-primary",
              )}
              aria-hidden="true"
            >
              <ArrowUp className="size-3.5" strokeWidth={2.5} />
            </span>
          </button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{own ? "Tu ne peux pas voter pour ton commentaire" : voted ? "Retirer mon up" : "Up"}</TooltipContent>
    </Tooltip>
  );
}
