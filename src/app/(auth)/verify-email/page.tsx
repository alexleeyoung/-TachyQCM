import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/auth/FormAlert";
import { buttonVariants } from "@/components/ui/button";
import { CONTINUE_PATH } from "@/lib/faculty/paths";
import { verifyEmailToken } from "@/server/account";

export const metadata: Metadata = { title: "Confirmation de l'email · TachyQCM" };

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <AuthCard title="Confirmation de l'email">
      <Suspense fallback={<AuthFormSkeleton fields={0} />}>
        <VerifyContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function VerifyContent({ searchParams }: { searchParams: PageProps<"/verify-email">["searchParams"] }) {
  const { token } = await searchParams;
  const result = typeof token === "string" && token.length > 0 ? await verifyEmailToken(token) : "invalid";

  if (result === "verified") {
    return (
      <>
        <FormAlert message="Ton email est confirmé. Tu peux maintenant activer ton abonnement." />
        <Link href={CONTINUE_PATH} className={buttonVariants({ className: "h-10 w-full" })}>
          Aller au tableau de bord
        </Link>
      </>
    );
  }
  return (
    <>
      <FormAlert
        error={
          result === "expired"
            ? "Ce lien a expiré (il est valable 24 heures). Renvoie l'email depuis ton tableau de bord."
            : "Ce lien n'est plus valable. Il a peut-être déjà été utilisé."
        }
      />
      <Link href={CONTINUE_PATH} className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}>
        Aller au tableau de bord
      </Link>
    </>
  );
}
