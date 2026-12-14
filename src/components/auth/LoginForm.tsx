"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { loginAction, type FormState } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { WRONG_CREDENTIALS_MESSAGE, forgotPasswordHref } from "@/lib/auth/password";

interface LoginFormProps {
  callbackUrl?: string;
  notice?: FormState;
  /** `?email=` after a password reset. */
  defaultEmail?: string;
}

export function LoginForm({ callbackUrl, notice, defaultEmail }: LoginFormProps) {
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
  // Followed by the "Mot de passe oublié ?" links, so the next page has the address already
  const [email, setEmail] = useState(defaultEmail ?? "");
  const shown = state.error || state.message ? state : notice;
  const forgotHref = forgotPasswordHref(email);

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={shown?.error} message={shown?.message} />
      {shown?.error === WRONG_CREDENTIALS_MESSAGE ? (
        <p className="-mt-2 text-xs text-muted-foreground">
          Tu ne te souviens plus de ton mot de passe ?{" "}
          <Link href={forgotHref} className="font-medium text-foreground underline underline-offset-4">
            Le réinitialiser
          </Link>
        </p>
      ) : null}
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
      <FormField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email ?? defaultEmail}
        onChange={(e) => setEmail(e.target.value)}
        errors={state.fieldErrors?.email}
      />
      <div className="grid gap-1.5">
        <PasswordField
          name="password"
          label="Mot de passe"
          autoComplete="current-password"
          required
          autoFocus={Boolean(defaultEmail)}
          errors={state.fieldErrors?.password}
        />
        <Link href={forgotHref} className="justify-self-end text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>
      <SubmitButton className="h-10 w-full">Se connecter</SubmitButton>
    </form>
  );
}
