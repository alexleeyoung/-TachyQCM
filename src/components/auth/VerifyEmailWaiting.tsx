"use client";

import { MailCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";

import {
  changeEmailAction,
  refreshVerificationAction,
  resendVerificationAction,
  signOutAction,
  type FormState,
} from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Button } from "@/components/ui/button";
import { VERIFY_POLL_MS } from "@/lib/auth/verification";

interface VerifyEmailWaitingProps {
  email: string;
  /** "none": the last link expired (or none was sent). */
  link: "valid" | "none";
  /** The first email couldn't be sent at registration. */
  failed: boolean;
  callbackUrl: string;
}

/** "Vérifie ta boîte mail": moves on by itself once the link was clicked, here or on another device. */
export function VerifyEmailWaiting({ email, link, failed, callbackUrl }: VerifyEmailWaitingProps) {
  const router = useRouter();
  const [resendState, resend] = useActionState(resendVerificationAction, {});
  const [changing, setChanging] = useState(false);
  // A new address: close the form and show it (the page re-reads the email)
  const [changeState, change] = useActionState(async (prev: FormState, formData: FormData) => {
    const next = await changeEmailAction(prev, formData);
    if (next.message) {
      setChanging(false);
      router.refresh();
    }
    return next;
  }, {});
  const [notYet, setNotYet] = useState(false);
  const [checking, startCheck] = useTransition();
  const leaving = useRef(false);

  const check = useCallback(async (manual: boolean) => {
    if (leaving.current) return;
    const { to } = await refreshVerificationAction(callbackUrl);
    if (to) {
      leaving.current = true;
      // Full navigation: the refreshed cookie must reach the proxy
      window.location.assign(to);
      await new Promise(() => {});
    }
    if (manual) setNotYet(true);
  }, [callbackUrl]);

  // On load, on focus and every 10 s while the tab is visible
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === "visible") void check(false).catch(() => {});
    };
    run();
    const timer = window.setInterval(run, VERIFY_POLL_MS);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
    };
  }, [check]);

  const intro =
    link === "none" && !failed
      ? "Ton dernier lien a expiré. Renvoie un nouvel email pour confirmer ton adresse."
      : "Clique sur le lien de l'email pour confirmer ton adresse. Pense à regarder dans les spams.";

  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3 rounded-xl border bg-muted/40 p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background text-primary">
          <MailCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 text-sm">
          <p className="text-muted-foreground">
            {resendState.message
              ? "Email envoyé à"
              : failed || link === "none" || resendState.error
                ? "Ton adresse"
                : "Email envoyé à"}
          </p>
          <p className="break-all font-medium">{email}</p>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">{intro}</p>

      {failed && !resendState.message && (
        <FormAlert error="L'envoi de l'email a échoué. Renvoie-le avec le bouton ci-dessous." />
      )}
      <FormAlert error={resendState.error} message={resendState.message ?? changeState.message} />
      {notYet && !checking && <FormAlert error="Ton email n'est pas encore confirmé. Clique sur le lien reçu." />}

      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          className="h-10 w-full sm:order-2"
          loading={checking}
          onClick={() => startCheck(() => check(true))}
        >
          J&apos;ai confirmé mon email
        </Button>
        <form action={resend} className="sm:order-1">
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <SubmitButton variant="outline" className="h-10 w-full">
            Renvoyer l&apos;email
          </SubmitButton>
        </form>
      </div>

      {changing ? (
        <form action={change} className="grid gap-3 rounded-xl border p-3" noValidate>
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <FormAlert error={changeState.error} />
          <FormField
            name="email"
            label="Nouvelle adresse email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            autoFocus
            defaultValue={changeState.values?.email}
            errors={changeState.fieldErrors?.email}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="ghost" className="h-10 w-full" onClick={() => setChanging(false)}>
              Annuler
            </Button>
            <SubmitButton className="h-10 w-full">Changer et renvoyer</SubmitButton>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Button type="button" variant="link" className="h-auto px-0" onClick={() => setChanging(true)}>
            Ce n&apos;est pas la bonne adresse ?
          </Button>
          <form action={signOutAction}>
            <Button type="submit" variant="link" className="h-auto px-0 text-muted-foreground">
              Se déconnecter
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
