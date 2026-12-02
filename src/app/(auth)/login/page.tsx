import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import type { FormState } from "@/actions/auth";
import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeCallbackUrl } from "@/lib/auth/routes";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Connexion · TachyQCM" };

const DEVICE_LIMIT_MESSAGE =
  "Tu es déjà connecté sur 2 appareils. Déconnecte un appareil depuis ton compte pour continuer. " +
  "Depuis un appareil déjà connecté : menu du compte → Mes appareils → Déconnecter.";

/** Messages for ?error= (set by Auth.js redirects) and the other notices. */
function noticeFor(params: Record<string, string | string[] | undefined>): FormState | undefined {
  const error = typeof params.error === "string" ? params.error : undefined;
  const code = typeof params.code === "string" ? params.code : undefined;
  if (error === "DeviceLimit" || code === "DeviceLimit") return { error: DEVICE_LIMIT_MESSAGE };
  if (error === "OAuthAccountNotLinked") {
    return { error: "Cet email est déjà utilisé par un autre mode de connexion. Connecte-toi avec ton mot de passe." };
  }
  if (error === "AccessDenied") return { error: "Connexion refusée : ton email Google n'est pas vérifié." };
  if (error === "CredentialsSignin") return { error: "Email ou mot de passe incorrect." };
  if (error) return { error: "La connexion a échoué. Réessaie." };
  if (params.reset === "1") return { message: "Mot de passe modifié. Connecte-toi avec ton nouveau mot de passe." };
  return undefined;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard title="Connexion" description="Content de te revoir ! Connecte-toi pour reprendre tes révisions.">
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
          Créer un compte
        </Link>
      </p>
    </AuthCard>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const callbackUrl = safeCallbackUrl(params.callbackUrl);
  // Already signed in (device still valid): straight to the app
  if (await getSessionUser()) redirect(callbackUrl);

  return (
    <>
      <GoogleButton callbackUrl={callbackUrl} />
      <OrDivider />
      <LoginForm callbackUrl={callbackUrl} notice={noticeFor(params)} />
    </>
  );
}
