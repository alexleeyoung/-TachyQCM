"use client";

import { useActionState, useEffect, useSyncExternalStore } from "react";
import { BellRing, Check } from "lucide-react";

import { registerInterestAction, type InterestState } from "@/actions/faculties";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Input } from "@/components/ui/input";

const storageKey = (slug: string) => `tq_interest_${slug}`;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** "Me prévenir" on a faculty that isn't open yet (decision I7). Remembered on this device. */
export function InterestForm({ slug, name, email }: { slug: string; name: string; email?: string | null }) {
  const [state, action] = useActionState<InterestState, FormData>(registerInterestAction, {});
  const stored = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(storageKey(slug)) === "1",
    () => false,
  );

  useEffect(() => {
    if (state.success) window.localStorage.setItem(storageKey(slug), "1");
  }, [state.success, slug]);

  if (state.success || stored) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-xl bg-correct/10 px-3 py-2.5 text-sm font-medium text-correct">
        <Check className="size-4" aria-hidden="true" /> C&apos;est noté ✓
      </p>
    );
  }

  const inputId = `interest-${slug}`;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="faculty" value={slug} />
      {/* Honeypot: hidden from people, filled by bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <label htmlFor={inputId} className="text-xs text-muted-foreground">
        On t&apos;écrit une seule fois, quand la faculté ouvre.
      </label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="ton@email.com"
          defaultValue={email ?? undefined}
          aria-label={`Ton email pour être prévenu de l'ouverture de ${name}`}
          aria-invalid={state.error ? true : undefined}
          className="h-11 min-w-0 flex-1 rounded-xl"
        />
        <SubmitButton className="h-11 rounded-xl">
          <BellRing aria-hidden="true" /> Me prévenir
        </SubmitButton>
      </div>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
