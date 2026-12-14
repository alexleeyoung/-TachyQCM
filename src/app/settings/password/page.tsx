import type { Metadata } from "next";
import { Suspense } from "react";

import { PasswordSettings } from "@/components/profile/PasswordSettings";
import { Skeleton } from "@/components/ui/skeleton";
import { accountGone, requireUser } from "@/server/auth";
import { getPasswordStatus } from "@/server/account";

export const metadata: Metadata = { title: "Mot de passe · TachyQCM" };

export default function PasswordSettingsPage() {
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Mot de passe</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Tu restes connecté sur cet appareil. Un email te prévient à chaque changement.
        </p>
      </header>
      <Suspense fallback={<Skeleton className="h-80 w-full rounded-2xl" />}>
        <PasswordContent />
      </Suspense>
    </div>
  );
}

async function PasswordContent() {
  const user = await requireUser();
  const status = (await getPasswordStatus(user.id)) ?? accountGone();
  return <PasswordSettings {...status} />;
}
