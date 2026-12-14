import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { VerifyEmailWaiting } from "@/components/auth/VerifyEmailWaiting";
import { safeCallbackUrl } from "@/lib/auth/routes";
import { needsEmailVerification } from "@/lib/auth/verification";
import { getVerificationStatus } from "@/server/account";
import { accountGone, requireSignedIn } from "@/server/auth";

export const metadata: Metadata = { title: "Vérifie ta boîte mail · TachyQCM", robots: { index: false } };

/** An email + password student waits here until they click the link sent to their address. */
export default function VerifyEmailPendingPage({ searchParams }: PageProps<"/verify-email/pending">) {
  return (
    <AuthCard title="Vérifie ta boîte mail" description="Une dernière étape avant de commencer à réviser.">
      <Suspense fallback={<AuthFormSkeleton fields={0} />}>
        <PendingContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function PendingContent({ searchParams }: { searchParams: PageProps<"/verify-email/pending">["searchParams"] }) {
  const [params, user] = await Promise.all([searchParams, requireSignedIn()]);
  const callbackUrl = safeCallbackUrl(params.callbackUrl);
  // Staff, Google accounts and confirmed students have nothing to wait for
  if (!needsEmailVerification(user.role, user.verified)) redirect(callbackUrl);

  // A deleted account: signed out (a plain /login redirect sent the still-valid token back here)
  const status = (await getVerificationStatus(user.id)) ?? accountGone();

  return (
    <VerifyEmailWaiting
      email={status.email}
      link={status.link}
      failed={params.failed === "1"}
      callbackUrl={callbackUrl}
    />
  );
}
