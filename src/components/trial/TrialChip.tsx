"use client";

import { Hourglass } from "lucide-react";

import { useShellData } from "@/components/layout/DashboardShellProvider";
import { TrialCountdown } from "@/components/trial/TrialCountdown";
import { useTrialPopup } from "@/components/trial/TrialPopupProvider";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useMinuteNow } from "@/hooks/use-minute-now";
import { trialBadgeText } from "@/lib/subscriptions/trial";

/** The running trial the chip and the menu line show; null otherwise (or a paid period follows it). */
function useRunningTrial() {
  const { trial } = useShellData();
  return trial?.kind === "running" && !trial.paidNext ? trial : null;
}

/** Top bar, from 640px: "Essai · 2 j 5 h", reopening the trial popup. */
export function TrialChip() {
  const trial = useRunningTrial();
  const { open } = useTrialPopup();
  const now = useMinuteNow();
  if (!trial) return null;
  const label = trialBadgeText(new Date(trial.expiresAt), new Date(now)).text;
  return (
    <button
      type="button"
      onClick={() => open()}
      aria-label={`${label}, voir mon essai`}
      className="hidden h-8 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-xs outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
      suppressHydrationWarning
    >
      <Hourglass className="size-3.5 text-muted-foreground" aria-hidden="true" />
      <TrialCountdown expiresAt={trial.expiresAt} prefix="Essai" />
    </button>
  );
}

/** Phones (< 640px): the same line in the user menu. */
export function TrialMenuItem() {
  const trial = useRunningTrial();
  const { open } = useTrialPopup();
  if (!trial) return null;
  return (
    <div className="sm:hidden">
      <DropdownMenuItem onSelect={() => open()}>
        <Hourglass /> <TrialCountdown expiresAt={trial.expiresAt} prefix="Essai" />
      </DropdownMenuItem>
    </div>
  );
}
