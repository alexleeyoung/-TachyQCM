"use client";

import { useActionState } from "react";

import { resetPasswordAction } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { PASSWORD_RULES, PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/shared/SubmitButton";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={state.error ?? state.fieldErrors?.token?.[0]} />
      <input type="hidden" name="token" value={token} />
      <PasswordField
        name="password"
        label="Nouveau mot de passe"
        autoComplete="new-password"
        required
        hint={PASSWORD_RULES}
        errors={state.fieldErrors?.password}
      />
      <PasswordField
        name="confirmPassword"
        label="Confirmer le mot de passe"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton className="h-10 w-full">Enregistrer le mot de passe</SubmitButton>
    </form>
  );
}
