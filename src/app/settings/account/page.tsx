import type { Metadata } from "next";
import { Suspense } from "react";

import { DeleteAccountCard } from "@/components/profile/DeleteAccountCard";
import { Skeleton } from "@/components/ui/skeleton";
import { getAccountDeletionInfo } from "@/server/account-deletion";
import { accountGone, requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Compte · TachyQCM" };

export default function AccountSettingsPage() {
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Compte</h1>
        <p className="text-sm text-muted-foreground text-pretty">Gère ton compte TachyQCM.</p>
      </header>
      <Suspense fallback={<Skeleton className="h-56 w-full rounded-2xl" />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}

async function AccountContent() {
  const user = await requireUser();
  const info = (await getAccountDeletionInfo(user.id)) ?? accountGone();
  return <DeleteAccountCard info={info} />;
}
