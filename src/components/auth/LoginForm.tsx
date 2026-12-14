"use client";

import Link from "next/link";
import { useActionState } from "react";

import { loginAction, type FormState } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/shared/SubmitButton";

export function LoginForm({ callbackUrl, notice }: { callbackUrl?: string; notice?: FormState }) {
  const [state, action] = useActionState(async (prev: FormState, formData: FormData) => {
    const next = await loginAction(prev, formData);
    if (next.redirectTo) {
      // Full navigation: the browser follows /continue and the proxy's redirects for real
      window.location.assign(next.redirectTo);
      // Keeps the button busy until the next page replaces this one
      await new Promise(() => {});
    }
    return next;
  }, {});
  const shown = state.error || state.message ? state : notice;

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={shown?.error} message={shown?.message} />
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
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
      <div className="grid gap-1.5">
        <FormField
          name="password"
          label="Mot de passe"
          type="password"
          autoComplete="current-password"
          required
          errors={state.fieldErrors?.password}
        />
        <Link href="/forgot-password" className="justify-self-end text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>
      <SubmitButton className="h-10 w-full">Se connecter</SubmitButton>
    </form>
  );
}
