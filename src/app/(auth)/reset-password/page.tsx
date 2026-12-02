import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/auth/FormAlert";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { buttonVariants } from "@/components/ui/button";
import { getResetTokenStatus } from "@/server/account";

export const metadata: Metadata = { title: "Nouveau mot de passe · TachyQCM" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthCard title="Nouveau mot de passe" description="Tous tes appareils seront déconnectés après le changement.">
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
          error={status === "expired" ? "Ce lien a expiré (il est valable 1 heure)." : "Ce lien n'est plus valable."}
        />
        <Link href="/forgot-password" className={buttonVariants({ className: "h-10 w-full" })}>
          Demander un nouveau lien
        </Link>
      </>
    );
  }
  return <ResetPasswordForm token={token} />;
}
