"use client";

import { KeyRound } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { redeemCodeAction } from "@/actions/subscription";
import { FormAlert } from "@/components/auth/FormAlert";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCodeInput } from "@/lib/subscriptions/codes";

/** "J'ai un code": the most common way to activate a year, so it comes first. */
export function CodeRedeemCard({ disabled }: { disabled: boolean }) {
  const [state, action] = useActionState(redeemCodeAction, {});
  const [code, setCode] = useState("");
  const [seenState, setSeenState] = useState(state);
  const error = state.fieldErrors?.code?.[0];

  // Clear the field after a success only (a mistyped code stays editable after an error)
  if (state !== seenState) {
    setSeenState(state);
    if (state.message) setCode("");
  }

  useEffect(() => {
    if (state.message) toast.success(state.message);
  }, [state]);

  return (
    <Card id="code" className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <KeyRound className="size-4" aria-hidden="true" />
          </span>
          J&apos;ai un code
        </CardTitle>
        <CardDescription>Entre le code acheté auprès de ta faculté ou d&apos;un revendeur : l&apos;année est activée tout de suite.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="grid gap-3" noValidate>
          <FormAlert error={state.error} message={state.message} />
          <div className="grid gap-1.5">
            <Label htmlFor="code" className="sr-only">
              Code d&apos;activation
            </Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="code"
                name="code"
                value={code}
                onChange={(e) => setCode(formatCodeInput(e.target.value))}
                placeholder="TQ-XXXX-XXXX"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                maxLength={12}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "code-error" : undefined}
                className="h-11 font-mono text-base tracking-widest uppercase sm:flex-1"
              />
              <SubmitButton className="h-11 sm:w-32" disabled={disabled || code.length < 12}>
                Activer
              </SubmitButton>
            </div>
            {error && (
              <p id="code-error" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
