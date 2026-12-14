"use client";

import { useEffect, useState } from "react";

import { refreshVerificationAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";

async function continueTo(next: string): Promise<void> {
  const { to } = await refreshVerificationAction(next);
  window.location.assign(to ?? next);
}

/**
 * After the link was clicked in the browser that is logged in: the token learns it, then a full
 * navigation to where the student was headed (the new cookie must reach the proxy).
 */
export function VerifiedContinue({ next }: { next: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    continueTo(next).catch(() => setFailed(true));
  }, [next]);

  return (
    <Button
      className="h-10 w-full"
      loading={!failed}
      onClick={() => {
        setFailed(false);
        continueTo(next).catch(() => setFailed(true));
      }}
    >
      {failed ? "Continuer" : "Redirection…"}
    </Button>
  );
}
