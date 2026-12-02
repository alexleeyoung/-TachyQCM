"use client";

import { CircleCheck, KeyRound, Lock } from "lucide-react";
import { REGEXP_ONLY_DIGITS_AND_CHARS } from "input-otp";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { redeemCodeAction } from "@/actions/subscription";
import { FormAlert } from "@/components/auth/FormAlert";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";

const CODE_LENGTH = 10;
const GROUPS = [
  { start: 0, size: 2, className: "flex-[2]" },
  { start: 2, size: 4, className: "flex-[4]" },
  { start: 6, size: 4, className: "flex-[4]" },
];

const SLOT_CLASS =
  "h-11 min-w-0 flex-1 font-mono text-base font-semibold uppercase sm:h-12 sm:text-lg dark:bg-input/30 bg-background";

/** "J'ai un code": the most common way to activate a year, so it comes first. */
export function CodeRedeemCard({ disabled }: { disabled: boolean }) {
  const [state, action] = useActionState(redeemCodeAction, {});
  const [code, setCode] = useState("");
  const [seenState, setSeenState] = useState(state);
  const error = state.fieldErrors?.code?.[0];

  // Clear the slots after a success only (a mistyped code stays editable after an error)
  if (state !== seenState) {
    setSeenState(state);
    if (state.message) setCode("");
  }

  useEffect(() => {
    if (state.message) toast.success(state.message);
  }, [state]);

  return (
    <Card id="code" className="scroll-mt-24 overflow-hidden motion-safe:animate-rise-in">
      <CardContent className="grid gap-5 md:grid-cols-[auto_1fr] md:items-start">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <KeyRound className="size-6" aria-hidden="true" />
        </span>

        <form action={action} className="grid min-w-0 gap-4" noValidate>
          <div>
            <h2 className="text-lg font-semibold">J&apos;ai un code</h2>
            <p className="text-sm text-muted-foreground">
              Entre le code acheté auprès de ta faculté ou d&apos;un revendeur : l&apos;année est activée tout de suite.
            </p>
          </div>

          {state.message ? (
            <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <CircleCheck className="size-5 shrink-0 motion-safe:animate-pop-in" aria-hidden="true" />
              {state.message}
            </p>
          ) : (
            <FormAlert error={state.error} />
          )}

          <Field data-invalid={error ? true : undefined} data-disabled={disabled || undefined}>
            <FieldLabel htmlFor="code" className="sr-only">
              Code d&apos;activation
            </FieldLabel>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <InputOTP
                id="code"
                name="code"
                maxLength={CODE_LENGTH}
                value={code}
                onChange={(value) => setCode(value.toUpperCase())}
                pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
                pasteTransformer={(text) => text.replace(/[^a-z0-9]/gi, "").toUpperCase()}
                disabled={disabled}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "code-error" : "code-help"}
                containerClassName="w-full gap-1.5 sm:max-w-md sm:gap-2"
              >
                {GROUPS.map((group, i) => (
                  <div key={group.start} className="contents">
                    {i > 0 && <InputOTPSeparator className="shrink-0 text-muted-foreground" />}
                    <InputOTPGroup className={group.className}>
                      {Array.from({ length: group.size }, (_, j) => (
                        <InputOTPSlot key={j} index={group.start + j} className={SLOT_CLASS} aria-invalid={error ? true : undefined} />
                      ))}
                    </InputOTPGroup>
                  </div>
                ))}
              </InputOTP>
              <SubmitButton className="h-11 shrink-0 sm:h-12 sm:w-32" disabled={disabled || code.length < CODE_LENGTH}>
                Activer
              </SubmitButton>
            </div>
            {disabled ? (
              <FieldDescription className="flex items-center gap-1.5">
                <Lock className="size-3.5" aria-hidden="true" /> Confirme ton email pour activer un code.
              </FieldDescription>
            ) : (
              <FieldDescription id="code-help">Format TQ-XXXX-XXXX · tu peux coller le code entier.</FieldDescription>
            )}
            <FieldError id="code-error">{error}</FieldError>
          </Field>
        </form>
      </CardContent>
    </Card>
  );
}
