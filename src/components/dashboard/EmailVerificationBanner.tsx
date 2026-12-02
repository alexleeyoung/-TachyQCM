"use client";

import { MailWarning } from "lucide-react";
import { useActionState } from "react";

import { resendVerificationAction } from "@/actions/auth";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { SubmitButton } from "@/components/shared/SubmitButton";

/** Shown until the email is confirmed: redeeming a code or paying needs a verified email. */
export function EmailVerificationBanner() {
  const { user } = useShellData();
  const [state, action] = useActionState(resendVerificationAction, {});
  if (user.emailVerified) return null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
      <MailWarning className="size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <div className="flex-1 text-sm">
        <p className="font-medium">Confirme ton email pour activer ton abonnement</p>
        <p className="text-muted-foreground">
          On a envoyé un lien à <span className="font-medium text-foreground">{user.email}</span>.
        </p>
        <p role="status" className={state.error ? "text-destructive" : "text-muted-foreground"}>
          {state.error ?? state.message}
        </p>
      </div>
      <form action={action}>
        <SubmitButton variant="outline" size="sm" className="w-full sm:w-auto">
          Renvoyer l&apos;email
        </SubmitButton>
      </form>
    </div>
  );
}
