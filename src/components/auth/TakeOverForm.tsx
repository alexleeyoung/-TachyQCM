"use client";

import { useState } from "react";

import { takeOverSessionAction } from "@/actions/auth";
import { SubmitButton } from "@/components/shared/SubmitButton";

/** "Continuer ici": a full navigation once the action's new cookie is stored (see takeOverSessionAction). */
export function TakeOverForm({ callbackUrl, className }: { callbackUrl: string; className?: string }) {
  const [error, setError] = useState<string | null>(null);

  async function takeOver(formData: FormData) {
    setError(null);
    const result = await takeOverSessionAction(formData);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    window.location.assign(result.to);
    // Keeps the button busy until the next page replaces this one
    await new Promise(() => {});
  }

  return (
    <form action={takeOver} className={className}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <SubmitButton className="h-10 w-full">Continuer ici</SubmitButton>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
