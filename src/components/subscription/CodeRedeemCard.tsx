"use client";

import Link from "next/link";
import { ArrowRight, CircleCheck, KeyRound, Lock } from "lucide-react";
import { REGEXP_ONLY_DIGITS_AND_CHARS } from "input-otp";
import { useActionState, useEffect, useState, type ClipboardEvent } from "react";
import { toast } from "sonner";

import { redeemCodeAction } from "@/actions/subscription";
import { FormAlert } from "@/components/auth/FormAlert";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { ActivationDialog } from "@/components/subscription/activation/ActivationDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { facultyPath } from "@/lib/faculty/paths";
import { CODE_GROUPS, CODE_SLOTS, codePrefix, compactCode, pastedCode, type CodeFormat } from "@/lib/subscriptions/codes";

// Group widths follow their slot counts (flex-[n]) so 13 slots still fit at 320px
const GROUP_FLEX: Record<number, string> = { 2: "min-w-0 flex-[2]", 3: "min-w-0 flex-[3]", 4: "min-w-0 flex-[4]" };

const SLOT_CLASS =
  // w-0 + flex-1: the slot's fixed size-8 width no longer sets the row's minimum width
  "h-11 w-0 min-w-0 flex-1 px-0 font-mono text-sm font-semibold uppercase sm:h-12 sm:text-lg dark:bg-input/30 bg-background";

const FORMAT_HELP: Record<CodeFormat, string> = {
  new: "Format TQ-XXX-XXXX-XXXX · le groupe du milieu est la faculté du code.",
  old: "Ancien format TQ-XXXX-XXXX.",
};

/**
 * "J'ai un code": the most common way to activate a year, so it comes first.
 * New codes show their faculty (TQ-ALG-7K2P-9XWD, I4): the faculty group starts with
 * this faculty's code and stays editable. Old codes (TQ-7K2P-9XWD) have their own layout,
 * chosen by a paste of a whole old code or by the "Ancien code" button.
 */
export function CodeRedeemCard({ disabled }: { disabled: boolean }) {
  const faculty = useFaculty();
  const prefix = codePrefix(faculty.code);
  const [state, action] = useActionState(redeemCodeAction, {});
  const [format, setFormat] = useState<CodeFormat>("new");
  const [code, setCode] = useState(prefix);
  const [seenState, setSeenState] = useState(state);
  const error = state.fieldErrors?.code?.[0];
  const slots = CODE_SLOTS[format];
  // A code of another faculty was redeemed (S1): offer to go there
  const elsewhere = state.message && state.faculty && state.faculty.slug !== faculty.slug ? state.faculty : null;

  // Payment success (P4): the success popup opens at once; its notification is already seen
  const [popupOpen, setPopupOpen] = useState(false);

  // Reset the slots after a success only (a mistyped code stays editable after an error)
  if (state !== seenState) {
    setSeenState(state);
    if (state.message) {
      setFormat("new");
      setCode(prefix);
    }
    if (state.activation) setPopupOpen(true);
  }

  useEffect(() => {
    // Without the popup's data (lookup failed), the old toast
    if (state.message && !state.activation) toast.success(state.message);
  }, [state]);

  function switchFormat(next: CodeFormat) {
    setFormat(next);
    setCode(next === "new" ? prefix : "TQ");
  }

  // A whole code pasted anywhere in the slots replaces the value (and picks its layout)
  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    const pasted = pastedCode(event.clipboardData.getData("text"));
    if (!pasted) return;
    event.preventDefault();
    event.stopPropagation();
    setFormat(pasted.format);
    setCode(pasted.value);
  }

  // Each group starts where the previous ones end
  const groups = CODE_GROUPS[format].map((size, i, sizes) => ({
    start: sizes.slice(0, i).reduce((sum, n) => sum + n, 0),
    size,
  }));

  return (
    <Card id="code" className="scroll-mt-24 overflow-hidden motion-safe:animate-rise-in">
      {state.activation && (
        <ActivationDialog
          open={popupOpen}
          items={[state.activation]}
          total={1}
          currentFacultySlug={faculty.slug}
          onClose={() => setPopupOpen(false)}
        />
      )}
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
            <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-sm font-medium text-success">
              <CircleCheck className="size-5 shrink-0 motion-safe:animate-pop-in" aria-hidden="true" />
              <span className="min-w-0 flex-1">{state.message}</span>
              {elsewhere && (
                <Button asChild size="sm" variant="outline" className="rounded-lg">
                  <Link href={facultyPath(elsewhere.slug, "/dashboard")}>
                    Aller à {elsewhere.name} <ArrowRight />
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <FormAlert error={state.error} />
          )}

          <Field data-invalid={error ? true : undefined} data-disabled={disabled || undefined}>
            <FieldLabel htmlFor="code-input" className="sr-only">
              Code d&apos;activation
            </FieldLabel>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="w-full sm:max-w-md" onPasteCapture={onPaste}>
                <InputOTP
                  key={format}
                  id="code-input"
                  name="code"
                  maxLength={slots}
                  value={code}
                  onChange={(value) => setCode(compactCode(value))}
                  pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
                  pasteTransformer={compactCode}
                  disabled={disabled}
                  autoComplete="off"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "code-error" : "code-help"}
                  containerClassName="w-full gap-1 sm:gap-2"
                >
                  {groups.map((group, i) => (
                    <div key={group.start} className="contents">
                      {i > 0 && <InputOTPSeparator className="flex shrink-0 items-center text-muted-foreground [&_svg]:size-3 sm:[&_svg]:size-4" />}
                      <InputOTPGroup className={GROUP_FLEX[group.size]}>
                        {Array.from({ length: group.size }, (_, j) => (
                          <InputOTPSlot key={j} index={group.start + j} className={SLOT_CLASS} aria-invalid={error ? true : undefined} />
                        ))}
                      </InputOTPGroup>
                    </div>
                  ))}
                </InputOTP>
              </div>
              <SubmitButton className="h-11 shrink-0 sm:h-12 sm:w-32" disabled={disabled || code.length < slots}>
                Activer
              </SubmitButton>
            </div>
            {disabled ? (
              <FieldDescription className="flex items-center gap-1.5">
                <Lock className="size-3.5" aria-hidden="true" /> Confirme ton email pour activer un code.
              </FieldDescription>
            ) : (
              <FieldDescription id="code-help" className="flex flex-wrap items-center gap-x-2">
                <span>{FORMAT_HELP[format]} Tu peux coller le code entier.</span>
                <button
                  type="button"
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                  onClick={() => switchFormat(format === "new" ? "old" : "new")}
                >
                  {format === "new" ? "Ancien code (TQ-XXXX-XXXX) ?" : "Nouveau format"}
                </button>
              </FieldDescription>
            )}
            <FieldError id="code-error">{error}</FieldError>
          </Field>
        </form>
      </CardContent>
    </Card>
  );
}
