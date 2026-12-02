import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { AFTER_REGISTER_REDIRECT, DEFAULT_REDIRECT } from "@/lib/auth/routes";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Créer un compte · TachyQCM" };

export default function RegisterPage() {
  return (
    <AuthCard title="Créer un compte" description="Les QCM des examens passés de ta faculté, corrigés et expliqués.">
      <Suspense fallback={<AuthFormSkeleton fields={4} />}>
        <RegisterContent />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        Déjà un compte ?{" "}
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Se connecter
        </Link>
      </p>
    </AuthCard>
  );
}

async function RegisterContent() {
  if (await getSessionUser()) redirect(DEFAULT_REDIRECT);
  return (
    <>
      <GoogleButton callbackUrl={AFTER_REGISTER_REDIRECT} />
      <OrDivider />
      <RegisterForm />
    </>
  );
}
