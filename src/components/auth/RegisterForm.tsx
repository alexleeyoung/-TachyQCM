"use client";

import { useActionState } from "react";

import { registerAction } from "@/actions/auth";
import { DeviceIdField } from "@/components/auth/DeviceIdField";
import { FormAlert } from "@/components/auth/FormAlert";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

/** `faculty`: the faculty landing page the student came from (lands on its subscription page). */
export function RegisterForm({ faculty }: { faculty?: string }) {
  const [state, action] = useActionState(registerAction, {});
  const termsError = state.fieldErrors?.acceptTerms?.[0];

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert error={state.error} />
      <DeviceIdField />
      {faculty && <input type="hidden" name="faculty" value={faculty} />}
      <FormField
        name="name"
        label="Nom complet"
        autoComplete="name"
        required
        defaultValue={state.values?.name}
        errors={state.fieldErrors?.name}
      />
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
      <FormField
        name="password"
        label="Mot de passe"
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
      <div className="grid gap-1.5">
        <div className="flex items-start gap-2.5">
          <Checkbox
            id="acceptTerms"
            name="acceptTerms"
            className="mt-0.5"
            aria-invalid={termsError ? true : undefined}
            aria-describedby={termsError ? "acceptTerms-error" : undefined}
          />
          <Label htmlFor="acceptTerms" className="text-sm leading-snug font-normal">
            J&apos;accepte les conditions d&apos;utilisation
          </Label>
        </div>
        {termsError && (
          <p id="acceptTerms-error" className="text-xs text-destructive">
            {termsError}
          </p>
        )}
      </div>
      <SubmitButton className="h-10 w-full">Créer mon compte</SubmitButton>
    </form>
  );
}
