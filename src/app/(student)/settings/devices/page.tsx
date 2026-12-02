import type { Metadata } from "next";
import { Globe, Smartphone } from "lucide-react";
import { Suspense } from "react";

import { removeDeviceAction } from "@/actions/auth";
import { SubmitButton } from "@/components/shared/SubmitButton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelative } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { listDevices } from "@/server/devices";

export const metadata: Metadata = { title: "Mes appareils · TachyQCM" };

const PLATFORM_LABELS = { ANDROID: "Android", IOS: "iOS", WEB: "Web" } as const;

export default function DevicesPage() {
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mes appareils</h1>
        <p className="text-sm text-muted-foreground">
          Ton compte peut être connecté sur 2 appareils. Déconnecte un appareil pour libérer une place.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Appareils connectés</CardTitle>
          <CardDescription>Un appareil déconnecté doit se reconnecter avec ton mot de passe ou Google.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<DevicesSkeleton />}>
            <DeviceList />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

// Data loading outside the component (the current time is read per request)
async function loadDevices() {
  const user = await requireUser();
  const devices = await listDevices(user.id);
  return { user, devices, now: Date.now() };
}

async function DeviceList() {
  const { user, devices, now } = await loadDevices();

  if (devices.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucun appareil enregistré.</p>;
  }

  return (
    <ul className="divide-y">
      {devices.map((d) => {
        const isCurrent = d.deviceId === user.deviceId;
        const Icon = d.platform === "WEB" ? Globe : Smartphone;
        return (
          <li key={d.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <span className="truncate">{d.deviceName ?? "Appareil"}</span>
                {isCurrent && <Badge variant="secondary">Cet appareil</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">
                {PLATFORM_LABELS[d.platform]} · vu {formatRelative(d.lastSeenAt.toISOString(), now)}
              </p>
            </div>
            <form action={removeDeviceAction}>
              <input type="hidden" name="id" value={d.id} />
              <SubmitButton variant="outline" size="sm" aria-label={`Déconnecter ${d.deviceName ?? "cet appareil"}`}>
                Déconnecter
              </SubmitButton>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

function DevicesSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement des appareils…</span>
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-8 w-24" />
        </div>
      ))}
    </div>
  );
}
