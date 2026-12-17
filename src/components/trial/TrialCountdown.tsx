"use client";

import { useMinuteNow } from "@/hooks/use-minute-now";
import { trialBadgeText, type TrialBadgeTone } from "@/lib/subscriptions/trial";
import { cn } from "@/lib/utils";

export const TONE_CLASS: Record<TrialBadgeTone, string> = {
  normal: "text-success",
  warning: "text-warning",
  ended: "text-muted-foreground",
};

/**
 * "Essai gratuit · 2 j 5 h", recomputed every minute while the tab is visible (no polling). Not a
 * live region: it would speak every minute.
 */
export function TrialCountdown({ expiresAt, prefix, className }: { expiresAt: string; prefix?: string; className?: string }) {
  const now = useMinuteNow();
  const { text, tone } = trialBadgeText(new Date(expiresAt), new Date(now), prefix);
  return (
    <span className={cn("font-medium tabular-nums", TONE_CLASS[tone], className)} suppressHydrationWarning>
      {text}
    </span>
  );
}

/** The text alone (tooltips, menus). */
export function useTrialCountdownText(expiresAt: string | null, prefix?: string): string | null {
  const now = useMinuteNow();
  return expiresAt ? trialBadgeText(new Date(expiresAt), new Date(now), prefix).text : null;
}
