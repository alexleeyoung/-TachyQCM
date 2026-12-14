import type { Metadata } from "next";
import { Suspense } from "react";

import { NotificationSettings } from "@/components/notifications/NotificationSettings";
import { Skeleton } from "@/components/ui/skeleton";
import { accountGone, requireUser } from "@/server/auth";
import { getNotificationSettings } from "@/server/notifications";

export const metadata: Metadata = { title: "Notifications · TachyQCM" };

export default function NotificationSettingsPage() {
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Choisis ce qui s&apos;affiche dans la cloche. Aucun e-mail n&apos;est envoyé : tout reste dans l&apos;application.
        </p>
      </header>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const user = await requireUser();
  return <NotificationSettings initial={(await getNotificationSettings(user.id)) ?? accountGone()} />;
}
