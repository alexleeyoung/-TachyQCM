"use client";

import { useActionState } from "react";

import { resetPasswordAction } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/shared/SubmitButton";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={state.error ?? state.fieldErrors?.token?.[0]} />
      <input type="hidden" name="token" value={token} />
      <FormField
        name="password"
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        required
        hint="Au moins 8 caractères, avec une lettre et un chiffre."
        errors={state.fieldErrors?.password}
      />
      <FormField
        name="confirmPassword"
        label="Confirmer le mot de passe"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton className="h-10 w-full">Enregistrer le mot de passe</SubmitButton>
    </form>
  );
}
