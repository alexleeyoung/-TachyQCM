import { MonitorSmartphone } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { cancelPendingLoginAction } from "@/actions/auth";
import { AuthCard, AuthFormSkeleton } from "@/components/auth/AuthCard";
import { TakeOverForm } from "@/components/auth/TakeOverForm";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { LOGIN_PATH, safeCallbackUrl } from "@/lib/auth/routes";
import { formatDateTime } from "@/lib/format";
import { getActiveSessionInfo } from "@/server/active-session";
import { getPendingSession, getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Compte déjà connecté · TachyQCM", robots: { index: false } };

/** A student logs in while the account is in use on another device: continue here or cancel. */
export default function ConfirmLoginPage({ searchParams }: PageProps<"/login/confirm">) {
  return (
    <AuthCard title="Ce compte est déjà connecté sur un autre appareil">
      <Suspense fallback={<AuthFormSkeleton fields={0} />}>
        <ConfirmContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function ConfirmContent({ searchParams }: { searchParams: PageProps<"/login/confirm">["searchParams"] }) {
  const params = await searchParams;
  const callbackUrl = safeCallbackUrl(params.callbackUrl);
  const pending = await getPendingSession();
  if (!pending) {
    // Already confirmed (or never pending): straight on; expired or signed out: log in again
    redirect((await getSessionUser()) ? callbackUrl : LOGIN_PATH);
  }

  const other = await getActiveSessionInfo(pending.id);
  const since = other?.since ? `connecté depuis le ${formatDateTime(other.since.toISOString())}` : null;

  return (
    <>
      <div className="flex items-start gap-3 rounded-xl border bg-muted/40 p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background text-muted-foreground">
          <MonitorSmartphone className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 text-sm">
          <p className="font-medium">{other?.label ?? "Autre appareil"}</p>
          {since && <p className="text-muted-foreground">{since}</p>}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Si tu continues, l&apos;autre appareil sera déconnecté. Un compte ne peut être utilisé que sur un seul appareil
        à la fois.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <TakeOverForm callbackUrl={callbackUrl} className="sm:order-2" />
        <form action={cancelPendingLoginAction} className="sm:order-1">
          <SubmitButton variant="outline" className="h-10 w-full">
            Annuler
          </SubmitButton>
        </form>
      </div>
    </>
  );
}
