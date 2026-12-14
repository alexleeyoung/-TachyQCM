import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import type { FormState } from "@/actions/auth";
import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { LoginForm } from "@/components/auth/LoginForm";
import { SELF_DELETED_MESSAGE } from "@/lib/auth/delete-account";
import { WRONG_CREDENTIALS_MESSAGE, prefillEmail } from "@/lib/auth/password";
import { safeCallbackUrl } from "@/lib/auth/routes";
import { ACCOUNT_GONE_PATH, DELETED_MESSAGE, REPLACED_MESSAGE } from "@/lib/auth/session";
import { accountExists } from "@/server/active-session";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Connexion · TachyQCM" };

/** Messages for ?error= (set by Auth.js redirects) and the other notices. */
function noticeFor(params: Record<string, string | string[] | undefined>): FormState | undefined {
  const error = typeof params.error === "string" ? params.error : undefined;
  if (error === "OAuthAccountNotLinked") {
    return { error: "Cet email est déjà utilisé par un autre mode de connexion. Connecte-toi avec ton mot de passe." };
  }
  if (error === "AccessDenied") return { error: "Connexion refusée : ton email Google n'est pas vérifié." };
  if (error === "CredentialsSignin") return { error: WRONG_CREDENTIALS_MESSAGE };
  if (error) return { error: "La connexion a échoué. Réessaie." };
  if (params.reason === "replaced") return { error: REPLACED_MESSAGE };
  if (params.reason === "deleted") return { error: DELETED_MESSAGE };
  if (params.reason === "account-deleted") return { message: SELF_DELETED_MESSAGE };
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
  // Already signed in: straight to the app; a deleted account's token is signed out instead
  // (sending it on looped back here). One primary-key read, only when a token is present.
  const user = await getSessionUser();
  if (user) redirect((await accountExists(user.id)) ? callbackUrl : ACCOUNT_GONE_PATH);

  return (
    <>
      <GoogleButton callbackUrl={callbackUrl} />
      <OrDivider />
      <LoginForm callbackUrl={callbackUrl} notice={noticeFor(params)} defaultEmail={prefillEmail(params.email)} />
    </>
  );
}
