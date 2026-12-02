"use client";

import { useActionState } from "react";

import { forgotPasswordAction } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/shared/SubmitButton";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, {});

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={state.error} message={state.message} />
      <FormField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <SubmitButton className="h-10 w-full">Envoyer le lien</SubmitButton>
    </form>
  );
}
