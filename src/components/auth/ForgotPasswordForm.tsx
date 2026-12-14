"use client";

import { useActionState } from "react";

import { forgotPasswordAction } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/shared/SubmitButton";

export function ForgotPasswordForm({ defaultEmail }: { defaultEmail?: string }) {
  const [state, action] = useActionState(forgotPasswordAction, {});
  const sent = Boolean(state.message);

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={state.error} message={state.message} />
      {sent ? (
        <p className="text-xs text-muted-foreground text-pretty">
          Le lien est valable 1 heure. Rien reçu après quelques minutes ? Regarde dans tes spams, puis redemande un lien :
          seul le dernier fonctionne.
        </p>
      ) : null}
      <FormField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        autoFocus={!defaultEmail}
        defaultValue={state.values?.email ?? defaultEmail}
        errors={state.fieldErrors?.email}
      />
      <SubmitButton className="h-10 w-full">{sent ? "Renvoyer le lien" : "Envoyer le lien"}</SubmitButton>
    </form>
  );
}
