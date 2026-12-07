"use client";

import { takeOverSessionAction } from "@/actions/auth";
import { SubmitButton } from "@/components/shared/SubmitButton";

/** "Continuer ici": a full navigation once the action's new cookie is stored (see takeOverSessionAction). */
export function TakeOverForm({ callbackUrl, className }: { callbackUrl: string; className?: string }) {
  async function takeOver(formData: FormData) {
    const { to } = await takeOverSessionAction(formData);
    window.location.assign(to);
    // Keeps the button busy until the next page replaces this one
    await new Promise(() => {});
  }

  return (
    <form action={takeOver} className={className}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <SubmitButton className="h-10 w-full">Continuer ici</SubmitButton>
    </form>
  );
}
