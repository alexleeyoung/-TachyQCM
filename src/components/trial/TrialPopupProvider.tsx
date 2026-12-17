"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { OVERLAY_WAIT_MS, overlayOnScreen } from "@/components/shared/overlays";
import { TrialEndedDialog } from "@/components/trial/TrialEndedDialog";
import { TrialRunningDialog } from "@/components/trial/TrialRunningDialog";
import { TrialWelcomeDialog, type WelcomeStep } from "@/components/trial/TrialWelcomeDialog";
import { popupFor, popupSeenKey, runningSeenKey, shouldShowPopup } from "@/lib/subscriptions/trial-popup";
import type { TrialOffer, TrialPeriodView, TrialView } from "@/types/trial";

type OpenDialog =
  | { kind: "welcome"; step: WelcomeStep; offers: TrialOffer[]; days: number }
  | { kind: "running" | "ended"; trial: TrialPeriodView };

interface TrialPopupContextValue {
  /** Opens the popup of the current trial state (the welcome popup at the given step). */
  open: (step?: WelcomeStep) => void;
}

const TrialPopupContext = createContext<TrialPopupContextValue | null>(null);

/** The chip, the subscription card and `NoActiveYearCard` reopen the popup; a no-op outside the student shell. */
export function useTrialPopup(): TrialPopupContextValue {
  return use(TrialPopupContext) ?? NOOP;
}

const NOOP: TrialPopupContextValue = { open: () => {} };

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function dialogFor(view: TrialView, step: WelcomeStep): OpenDialog {
  if (view.kind === "welcome") return { kind: "welcome", step, offers: view.offers, days: view.days };
  return { kind: view.kind, trial: view };
}

/**
 * Free trial popups (part 2): opens the welcome / running / ended popup once per visit
 * (`sessionStorage`), never on the excluded pages, after any splash or blocking popup; any close
 * writes the key. Mounted in the student layout inside the shell provider.
 */
export function TrialPopupProvider({ children }: { children: ReactNode }) {
  const { trial, user } = useShellData();
  const faculty = useFaculty();
  const pathname = usePathname();
  // The popup stays mounted once closed (its closing animation); a new opening remounts it
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [shown, setShown] = useState(false);
  const [openings, setOpenings] = useState(0);
  // The view the open popup belongs to: its key is written on close
  const [openedFor, setOpenedFor] = useState<TrialView | null>(null);

  const popup = popupFor(trial);
  const seenKey = trial && popup ? popupSeenKey(trial) : null;

  const show = useCallback((view: TrialView, step: WelcomeStep) => {
    setOpenedFor(view);
    setDialog(dialogFor(view, step));
    setOpenings((n) => n + 1);
    setShown(true);
  }, []);

  useEffect(() => {
    if (!trial || !seenKey || shown) return;
    const store = storage();
    // No sessionStorage (private mode): never open by itself, it couldn't remember the close
    const seen = !store || store.getItem(seenKey) !== null;
    if (!shouldShowPopup({ popup, pathname, seen })) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryOpen = () => {
      // A splash, the "déconnecté" dialog or the payment success popup: wait for it
      if (overlayOnScreen()) {
        timer = setTimeout(tryOpen, OVERLAY_WAIT_MS);
        return;
      }
      show(trial, "intro");
    };
    timer = setTimeout(tryOpen, OVERLAY_WAIT_MS);
    return () => clearTimeout(timer);
  }, [trial, seenKey, popup, pathname, shown, show]);

  const open = useCallback(
    (step: WelcomeStep = "intro") => {
      if (trial && popupFor(trial)) show(trial, step);
    },
    [trial, show],
  );

  const close = useCallback(() => {
    if (openedFor) storage()?.setItem(popupSeenKey(openedFor), "1");
    setShown(false);
  }, [openedFor]);

  const onStarted = useCallback((subscriptionId: string) => {
    storage()?.setItem(runningSeenKey(subscriptionId), "1");
  }, []);

  const value = useMemo(() => ({ open }), [open]);

  return (
    <TrialPopupContext value={value}>
      {children}
      {dialog?.kind === "welcome" && (
        <TrialWelcomeDialog
          // A new opening starts at its step (the dialog keeps its steps while open)
          key={openings}
          open={shown}
          onClose={close}
          initialStep={dialog.step}
          offers={dialog.offers}
          days={dialog.days}
          firstName={user.firstName || null}
          faculty={{ slug: faculty.slug, name: faculty.name }}
          onStarted={onStarted}
        />
      )}
      {dialog?.kind === "running" && <TrialRunningDialog key={openings} open={shown} onClose={close} trial={dialog.trial} />}
      {dialog?.kind === "ended" && <TrialEndedDialog key={openings} open={shown} onClose={close} trial={dialog.trial} />}
    </TrialPopupContext>
  );
}
