import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { prefillEmail } from "@/lib/auth/password";

export const metadata: Metadata = { title: "Mot de passe oublié · TachyQCM" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <AuthCard
      title="Mot de passe oublié"
      description="Entre ton email : on t'envoie un lien pour choisir un nouveau mot de passe."
    >
      <Suspense fallback={<AuthFormSkeleton />}>
        <ForgotContent searchParams={searchParams} />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Retour à la connexion
        </Link>
      </p>
    </AuthCard>
  );
}

async function ForgotContent({ searchParams }: { searchParams: PageProps<"/forgot-password">["searchParams"] }) {
  const { email } = await searchParams;
  return <ForgotPasswordForm defaultEmail={prefillEmail(email)} />;
}
