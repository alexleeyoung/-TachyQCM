"use client";

import { ChevronUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface UpvoteButtonProps {
  count: number;
  voted: boolean;
  /** Own comment: no vote. */
  own: boolean;
  onToggle: () => void;
}

/** "▲ Utile 14": filled once voted. */
export function UpvoteButton({ count, voted, own, onToggle }: UpvoteButtonProps) {
  const button = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={voted}
      aria-label={`Utile, ${count} vote${count > 1 ? "s" : ""}`}
      disabled={own}
      onClick={onToggle}
      className={cn("h-8 gap-1 rounded-full px-2.5 tabular-nums", voted && "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15")}
    >
      <ChevronUp className={cn("size-4", voted && "stroke-[2.5]")} aria-hidden="true" />
      Utile
      <span className="font-semibold">{count}</span>
    </Button>
  );
  if (!own) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button gets no pointer events: the span carries the tooltip */}
        <span tabIndex={0} className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent>Tu ne peux pas voter pour ton commentaire</TooltipContent>
    </Tooltip>
  );
}
