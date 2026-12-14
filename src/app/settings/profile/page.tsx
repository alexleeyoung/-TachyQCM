import type { Metadata } from "next";
import { Suspense } from "react";

import { ProfileForm } from "@/components/profile/ProfileForm";
import { Skeleton } from "@/components/ui/skeleton";
import { accountGone, requireUser } from "@/server/auth";
import { findMyProfile } from "@/server/profiles";

export const metadata: Metadata = { title: "Mon profil · TachyQCM" };

export default function ProfileSettingsPage() {
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Mon profil</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Ce que les autres étudiants voient à côté de tes commentaires. Ton adresse e-mail n&apos;est jamais affichée.
        </p>
      </header>
      <Suspense fallback={<Skeleton className="h-[32rem] w-full rounded-2xl" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const user = await requireUser();
  return <ProfileForm initial={(await findMyProfile(user.id)) ?? accountGone()} />;
}
