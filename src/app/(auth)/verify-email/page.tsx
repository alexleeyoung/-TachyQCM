import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/auth/FormAlert";
import { VerifiedContinue } from "@/components/auth/VerifiedContinue";
import { buttonVariants } from "@/components/ui/button";
import { LOGIN_PATH, safeCallbackUrl } from "@/lib/auth/routes";
import { verifyWaitPath } from "@/lib/auth/verification";
import { verifyEmailToken } from "@/server/account";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Confirmation de l'email · TachyQCM", robots: { index: false } };

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <AuthCard title="Confirmation de l'email">
      <Suspense fallback={<AuthFormSkeleton fields={0} />}>
        <VerifyContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

function loginHref(next: string): string {
  return `${LOGIN_PATH}?callbackUrl=${encodeURIComponent(next)}`;
}

async function VerifyContent({ searchParams }: { searchParams: PageProps<"/verify-email">["searchParams"] }) {
  const { token, next: rawNext } = await searchParams;
  // Where the student was headed at registration (e.g. their faculty's subscription page)
  const next = safeCallbackUrl(rawNext);
  const [result, user] = await Promise.all([
    typeof token === "string" && token.length > 0 ? verifyEmailToken(token) : Promise.resolve("invalid" as const),
    getSessionUser(),
  ]);

  if (result === "verified") {
    return (
      <>
        <FormAlert message="Ton email est confirmé. Bienvenue sur TachyQCM !" />
        {user ? (
          <VerifiedContinue next={next} />
        ) : (
          <Link href={loginHref(next)} className={buttonVariants({ className: "h-10 w-full" })}>
            Se connecter
          </Link>
        )}
      </>
    );
  }

  const error =
    result === "expired"
      ? "Ce lien a expiré (il est valable 24 heures). Demande un nouvel email."
      : "Ce lien n'est plus valable : il a peut-être déjà été utilisé, ou un email plus récent t'a été envoyé.";
  return (
    <>
      <FormAlert error={error} />
      {user ? (
        // Already confirmed: the waiting screen sends them straight on; else it offers a new email
        <Link href={verifyWaitPath(next)} className={buttonVariants({ className: "h-10 w-full" })}>
          {result === "expired" ? "Recevoir un nouveau lien" : "Continuer"}
        </Link>
      ) : (
        <Link href={loginHref(next)} className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}>
          Se connecter
        </Link>
      )}
    </>
  );
}
