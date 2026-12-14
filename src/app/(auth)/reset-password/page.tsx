import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/auth/FormAlert";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { buttonVariants } from "@/components/ui/button";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/password";
import { getResetTokenStatus } from "@/server/account";

// no-referrer: the token in the URL never leaves in a Referer header
export const metadata: Metadata = { title: "Nouveau mot de passe · TachyQCM", referrer: "no-referrer" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthCard
      title="Nouveau mot de passe"
      description="Après le changement, tu devras te reconnecter avec ton nouveau mot de passe."
    >
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function ResetContent({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const { token } = await searchParams;
  const status = typeof token === "string" && token.length > 0 ? await getResetTokenStatus(token) : "invalid";

  if (status !== "valid" || typeof token !== "string") {
    return (
      <>
        <FormAlert
          error={
            status === "expired"
              ? "Ce lien a expiré (il est valable 1 heure)."
              : status === "used"
                ? "Ce lien a déjà servi : ton mot de passe a été changé."
                : "Ce lien n'est plus valable. Seul le dernier lien demandé fonctionne."
          }
        />
        <Link href={FORGOT_PASSWORD_PATH} className={buttonVariants({ className: "h-10 w-full" })}>
          Demander un nouveau lien
        </Link>
        {status === "used" ? (
          <Link href="/login" className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}>
            Se connecter
          </Link>
        ) : null}
      </>
    );
  }
  return <ResetPasswordForm token={token} />;
}
