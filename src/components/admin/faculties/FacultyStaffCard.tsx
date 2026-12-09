"use client";

import Link from "next/link";
import { ChartColumn, UserMinus, UserPlus } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { assignStaffAction, unassignStaffAction } from "@/actions/admin/faculties";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { teamPath } from "@/lib/admin/team";
import { plural } from "@/lib/format";
import type { FacultyStaffMember } from "@/types/admin-faculties";

interface FacultyStaffCardProps {
  facultyId: string;
  facultySlug: string;
  facultyName: string;
  staff: FacultyStaffMember[];
}

/** "Équipe" (E1): the faculty's sub admins with their questions there; add by email, remove after a confirmation. */
export function FacultyStaffCard({ facultyId, facultySlug, facultyName, staff }: FacultyStaffCardProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<FacultyStaffMember | null>(null);
  const [adding, startAdding] = useTransition();
  const [pendingRemove, startRemove] = useTransition();
  const inputId = useId();
  const errorId = useId();

  function add(event: React.FormEvent) {
    event.preventDefault();
    startAdding(async () => {
      const result = await assignStaffAction({ id: facultyId, email });
      if (!result.success) {
        setError(result.fieldErrors?.email?.[0] ?? result.error);
        return;
      }
      setError(null);
      setEmail("");
      toast.success(`Sous-admin ajouté à ${facultyName}.`);
    });
  }

  function remove() {
    if (!removing) return;
    startRemove(async () => {
      const result = await unassignStaffAction({ id: facultyId, userId: removing.id });
      if (!result.success) toast.error(result.error);
      else toast.success(`${removing.name ?? removing.email} retiré de ${facultyName}.`);
      setRemoving(null);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Équipe</CardTitle>
        <CardDescription>
          {staff.length === 0 ? "Aucun sous-admin ne travaille sur cette faculté." : `${plural(staff.length, "sous-admin")} sur cette faculté`}
        </CardDescription>
        {staff.length > 0 && (
          <CardAction>
            <Button asChild variant="outline" size="sm">
              <Link href={teamPath(facultySlug)}>
                <ChartColumn /> Suivi de l&apos;équipe
              </Link>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {staff.length > 0 && (
          <ul className="divide-y rounded-xl border text-sm">
            {staff.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{member.name ?? member.email}</span>
                  {member.name && <span className="block truncate text-xs text-muted-foreground">{member.email}</span>}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {plural(member.drafts, "brouillon")} · {member.published} publiée{member.published > 1 ? "s" : ""}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setRemoving(member)} aria-label={`Retirer ${member.name ?? member.email}`}>
                    <UserMinus /> Retirer
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={add} className="grid gap-2">
          <Label htmlFor={inputId}>Ajouter un sous-admin</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={inputId}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom@exemple.com"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="min-w-0 flex-1 basis-48"
              required
            />
            <Button type="submit" loading={adding} disabled={email.trim() === ""}>
              <UserPlus /> Ajouter
            </Button>
          </div>
          {error && (
            <p id={errorId} className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      </CardContent>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Retirer ${removing?.name ?? removing?.email ?? ""} ?`}
        description={
          <p>
            Ce sous-admin n&apos;aura plus accès à {facultyName} dès sa prochaine page. Ses questions restent les siennes, et un
            administrateur peut toujours les modifier.
          </p>
        }
        confirmLabel="Retirer"
        destructive
        pending={pendingRemove}
        onConfirm={remove}
      />
    </Card>
  );
}
