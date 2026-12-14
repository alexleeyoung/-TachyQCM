"use client";

import { KeyRound } from "lucide-react";
import { useActionState } from "react";

import { changePasswordAction, requestPasswordSetupAction, type FormState } from "@/actions/auth";
import { FormAlert } from "@/components/auth/FormAlert";
import { PASSWORD_RULES, PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Card, CardContent } from "@/components/ui/card";

interface PasswordSettingsProps {
  email: string;
  hasPassword: boolean;
  hasGoogle: boolean;
}

/** /settings/password: change it (email + password accounts) or create one (Google-only accounts). */
export function PasswordSettings({ email, hasPassword, hasGoogle }: PasswordSettingsProps) {
  return (
    <Card>
      <CardContent className="grid gap-4">
        {hasPassword ? <ChangePasswordForm email={email} /> : <SetupPassword email={email} />}
        {hasGoogle ? (
          <p className="text-xs text-muted-foreground">
            Tu peux aussi te connecter avec Google ({email}).
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ChangePasswordForm({ email }: { email: string }) {
  const [state, action] = useActionState(changePasswordAction, {} as FormState);

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={state.error} message={state.message} />
      {/* Lets password managers save the new password for the right account */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordField
        name="currentPassword"
        label="Mot de passe actuel"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.currentPassword}
      />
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
        label="Confirmer le nouveau mot de passe"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton className="h-10 w-full sm:w-auto sm:justify-self-start">Changer le mot de passe</SubmitButton>
    </form>
  );
}

function SetupPassword({ email }: { email: string }) {
  const [state, action] = useActionState(requestPasswordSetupAction, {} as FormState);

  return (
    <form action={action} className="grid gap-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <KeyRound className="size-4" aria-hidden="true" />
        </span>
        <div className="grid gap-1">
          <p className="text-sm font-medium">Tu te connectes avec Google</p>
          <p className="text-sm text-muted-foreground text-pretty">
            Ton compte n&apos;a pas de mot de passe. Pour pouvoir aussi te connecter avec ton email, on t&apos;envoie un
            lien à <span className="font-medium text-foreground">{email}</span> pour en créer un.
          </p>
        </div>
      </div>
      <FormAlert error={state.error} message={state.message} />
      <SubmitButton variant="outline" className="h-10 w-full sm:w-auto sm:justify-self-start">
        {state.message ? "Renvoyer le lien" : "Créer un mot de passe"}
      </SubmitButton>
    </form>
  );
}
