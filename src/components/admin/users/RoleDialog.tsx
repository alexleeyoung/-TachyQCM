"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { setRoleAction } from "@/actions/admin/users";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ASSIGNABLE_ROLES, ROLE_LABELS, type AssignableRole } from "@/lib/admin/users";
import type { Role } from "@/lib/auth/roles";

interface RoleDialogProps {
  user: { id: string; name: string | null; email: string; role: Role };
  faculties: { id: string; name: string; hidden: boolean }[];
  onClose: () => void;
}

/** What changes for the account, said before confirming. */
function changeText(from: Role, to: AssignableRole, facultyNames: string[]): string {
  if (to === "SUB_ADMIN") {
    const where = facultyNames.length > 0 ? facultyNames.join(", ") : "les facultés choisies";
    const session =
      from === "USER" ? " Son appareil est déconnecté maintenant : sa prochaine connexion ouvre l'espace Questions." : " Le changement s'applique à sa prochaine page.";
    return `Il pourra créer des examens et publier des questions dans ${where}, sans accès au panneau admin.${session}`;
  }
  const lost = from === "ADMIN" ? "le panneau admin" : "l'espace Questions";
  return `Il perd ${lost} dès sa prochaine page et redevient un étudiant (ses abonnements restent). Les questions qu'il a écrites restent les siennes.`;
}

/** Étudiant ↔ Sous-admin. A new sub admin gets at least one faculty in the same step (E3). */
export function RoleDialog({ user, faculties, onClose }: RoleDialogProps) {
  const initial: AssignableRole = user.role === "SUB_ADMIN" ? "USER" : "SUB_ADMIN";
  const [role, setRole] = useState<AssignableRole>(initial);
  const [facultyIds, setFacultyIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const who = user.name ?? user.email;
  const names = faculties.filter((f) => facultyIds.includes(f.id)).map((f) => f.name);
  const unchanged = role === user.role;
  const missingFaculty = role === "SUB_ADMIN" && facultyIds.length === 0;

  function toggle(id: string) {
    setFacultyIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  function submit() {
    startTransition(async () => {
      const result = await setRoleAction({ userId: user.id, role, expectedRole: user.role, facultyIds: role === "SUB_ADMIN" ? facultyIds : [] });
      if (!result.success) {
        setError(result.fieldErrors?.facultyIds?.[0] ?? result.error);
        return;
      }
      toast.success(`${who} est maintenant ${ROLE_LABELS[result.data.role].toLowerCase()}.`);
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Changer le rôle de {who}</DialogTitle>
          <DialogDescription>Rôle actuel : {ROLE_LABELS[user.role]}. La promotion en admin se fait uniquement par le propriétaire.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <RadioGroup value={role} onValueChange={(v) => setRole(v as AssignableRole)} className="grid grid-cols-2 gap-2">
            {ASSIGNABLE_ROLES.map((r) => (
              <Label
                key={r}
                className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 font-normal has-data-[disabled]:cursor-not-allowed has-data-[disabled]:opacity-50 has-data-[state=checked]:border-primary"
              >
                <RadioGroupItem value={r} disabled={r === user.role} />
                {ROLE_LABELS[r]}
                {r === user.role && <span className="text-xs text-muted-foreground">(actuel)</span>}
              </Label>
            ))}
          </RadioGroup>

          {role === "SUB_ADMIN" && (
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">Facultés (au moins une)</legend>
              <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border p-1">
                {faculties.map((f) => (
                  <label key={f.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    <Checkbox checked={facultyIds.includes(f.id)} onCheckedChange={() => toggle(f.id)} />
                    {f.name}
                    {f.hidden && <span className="text-xs text-muted-foreground">(masquée)</span>}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {!unchanged && <p className="rounded-lg bg-muted/50 p-3 text-sm">{changeText(user.role, role, names)}</p>}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Annuler
          </Button>
          <Button onClick={submit} loading={pending} disabled={unchanged || missingFaculty}>
            {role === "SUB_ADMIN" ? "Nommer sous-admin" : "Repasser étudiant"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
