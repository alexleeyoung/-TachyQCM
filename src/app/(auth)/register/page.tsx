import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { afterRegisterPath } from "@/lib/auth/routes";
import { CONTINUE_PATH } from "@/lib/faculty/paths";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Créer un compte · TachyQCM" };

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <AuthCard title="Créer un compte" description="Les QCM des examens passés de ta faculté, corrigés et expliqués.">
      <Suspense fallback={<AuthFormSkeleton fields={4} />}>
        <RegisterContent searchParams={searchParams} />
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

async function RegisterContent({ searchParams }: { searchParams: PageProps<"/register">["searchParams"] }) {
  const [params, user] = await Promise.all([searchParams, getSessionUser()]);
  if (user) redirect(CONTINUE_PATH);
  // ?faculty=alger from a faculty landing page: the new account lands on its subscription page
  const faculty = typeof params.faculty === "string" && isValidFacultySlug(params.faculty) ? params.faculty : undefined;
  return (
    <>
      <GoogleButton callbackUrl={afterRegisterPath(faculty)} />
      <OrDivider />
      <RegisterForm faculty={faculty} />
    </>
  );
}
