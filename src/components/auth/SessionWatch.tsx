"use client";

import { useEffect, useState } from "react";

import { endReplacedSessionAction } from "@/actions/auth";
import { SubmitButton } from "@/components/shared/SubmitButton";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  ACCOUNT_GONE_PATH,
  ACTIVATION_EVENT,
  DELETED_MESSAGE,
  DELETED_TITLE,
  REPLACED_MESSAGE,
  REPLACED_TITLE,
  SESSION_POLL_MS,
  SESSION_STATUS_PATH,
  UNREAD_EVENT,
  type SessionStatusResponse,
} from "@/lib/auth/session";
import { clearTrialPopupKeys } from "@/lib/subscriptions/trial-popup";

/**
 * One device at a time: checks that this login still holds the account when the tab becomes
 * visible and every 60 s while it stays visible (hidden tabs never check). When another device
 * took it, a blocking dialog sends the student to /login?reason=replaced. Pages themselves
 * never query this (decision S1).
 */
export function SessionWatch() {
  // "replaced": another device took the account; "gone": the account was deleted
  const [ended, setEnded] = useState<"replaced" | "gone" | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;

    const stop = () => {
      stopped = true;
      clearInterval(timer);
    };

    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch(SESSION_STATUS_PATH, { cache: "no-store" });
        if (!res.ok) return;
        const status = (await res.json()) as SessionStatusResponse;
        if (!status.watch) stop();
        else if (!status.ok) {
          stop();
          setEnded(status.gone ? "gone" : "replaced");
        } else {
          if (typeof status.unread === "number") window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: status.unread }));
          if (status.activations) window.dispatchEvent(new CustomEvent(ACTIVATION_EVENT, { detail: status.activations }));
        }
      } catch {
        // Offline or network error: try again at the next tick
      }
    };

    const onVisibility = () => {
      clearInterval(timer);
      if (stopped || document.visibilityState !== "visible") return;
      void check();
      timer = setInterval(check, SESSION_POLL_MS);
    };

    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", check);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", check);
    };
  }, []);

  return (
    <AlertDialog open={ended !== null}>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()} data-blocking-dialog="">
        <AlertDialogHeader>
          <AlertDialogTitle>{ended === "gone" ? DELETED_TITLE : REPLACED_TITLE}</AlertDialogTitle>
          <AlertDialogDescription>{ended === "gone" ? DELETED_MESSAGE : REPLACED_MESSAGE}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {ended === "gone" ? (
            // The route handler clears the cookie (it only does so when the account is really gone)
            <Button asChild className="w-full sm:w-auto">
              <a href={ACCOUNT_GONE_PATH}>Retour à la connexion</a>
            </Button>
          ) : (
            <form action={endReplacedSessionAction} onSubmit={() => clearTrialPopupKeys(window.sessionStorage)} className="w-full sm:w-auto">
              <SubmitButton className="w-full">Se reconnecter</SubmitButton>
            </form>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
