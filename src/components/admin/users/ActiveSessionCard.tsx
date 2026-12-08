"use client";

import { LogOut, Smartphone } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { clearActiveSessionAction } from "@/actions/admin/users";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Role } from "@/lib/auth/roles";

interface ActiveSessionCardProps {
  userId: string;
  role: Role;
  session: { label: string | null; since: string | null } | null;
  now: number;
}

/** One device at a time (students): the device holding the account, and "Déconnecter" for support. */
export function ActiveSessionCard({ userId, role, session, now }: ActiveSessionCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  function disconnect() {
    startTransition(async () => {
      const result = await clearActiveSessionAction({ userId });
      setConfirming(false);
      if (!result.success) toast.error(result.error);
      else toast.success("Appareil déconnecté : il sera renvoyé à la connexion d'ici une minute.");
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Session active</CardTitle>
        <CardDescription>
          {role === "USER" ? "Un étudiant utilise son compte sur un seul appareil à la fois." : "Le personnel peut être connecté sur plusieurs appareils."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {session ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Smartphone className="size-5 text-muted-foreground" aria-hidden="true" />
            <div className="grid min-w-0 flex-1">
              <span className="font-medium">{session.label ?? "Appareil inconnu"}</span>
              {session.since && (
                <span className="text-xs text-muted-foreground">
                  Connecté <RelativeTime iso={session.since} now={now} />
                </span>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
              <LogOut /> Déconnecter
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune session active.</p>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Déconnecter cet appareil ?"
        description={
          <p>
            {session?.label ?? "L'appareil"} sera renvoyé à la page de connexion d&apos;ici une minute (ou dès qu&apos;il enregistre quelque chose).
            L&apos;étudiant pourra se reconnecter sur n&apos;importe quel appareil.
          </p>
        }
        confirmLabel="Déconnecter"
        pending={pending}
        onConfirm={disconnect}
      />
    </Card>
  );
}
