"use client";

import { Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { addStaffFacultyAction, removeStaffFacultyAction } from "@/actions/admin/users";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { staffRemovalProblem } from "@/lib/admin/users";

interface StaffFacultiesCardProps {
  userId: string;
  assigned: { id: string; name: string; color: string }[];
  all: { id: string; name: string; hidden: boolean }[];
}

/** A sub admin's faculties (same assignments as the faculty page's "Équipe"); never fewer than one. */
export function StaffFacultiesCard({ userId, assigned, all }: StaffFacultiesCardProps) {
  const [adding, setAdding] = useState("");
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const others = all.filter((f) => !assigned.some((a) => a.id === f.id));
  const lastOne = staffRemovalProblem("SUB_ADMIN", assigned.length);

  function add() {
    if (!adding) return;
    startTransition(async () => {
      const result = await addStaffFacultyAction({ userId, facultyId: adding });
      if (!result.success) toast.error(result.error);
      else toast.success(`Faculté ajoutée : ${all.find((f) => f.id === adding)?.name}.`);
      setAdding("");
    });
  }

  function remove() {
    if (!removing) return;
    startTransition(async () => {
      const result = await removeStaffFacultyAction({ userId, facultyId: removing.id });
      if (!result.success) toast.error(result.error);
      else toast.success(`${removing.name} retirée.`);
      setRemoving(null);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Facultés du sous-admin</CardTitle>
        <CardDescription>Il écrit des questions uniquement dans ces facultés. Un changement s&apos;applique à sa prochaine page.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ul className="flex flex-wrap gap-2">
          {assigned.map((f) => (
            <li key={f.id} data-faculty-color={f.color} className="inline-flex items-center gap-1.5 rounded-full border py-1 pr-1 pl-3 text-sm">
              <span className="size-2 rounded-full bg-faculty" aria-hidden="true" />
              {f.name}
              {lastOne ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="rounded-full p-0.5 opacity-40" aria-label={`Impossible de retirer ${f.name}`}>
                      <X className="size-3.5" aria-hidden="true" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">{lastOne}</TooltipContent>
                </Tooltip>
              ) : (
                <button type="button" onClick={() => setRemoving(f)} className="rounded-full p-0.5 hover:bg-foreground/10" aria-label={`Retirer ${f.name}`}>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {others.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Select value={adding} onValueChange={setAdding}>
              <SelectTrigger className="w-56" aria-label="Faculté à ajouter">
                <SelectValue placeholder="Ajouter une faculté" />
              </SelectTrigger>
              <SelectContent>
                {others.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.hidden ? `${f.name} (masquée)` : f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={add} disabled={!adding} loading={pending && adding !== ""}>
              <Plus /> Ajouter
            </Button>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Retirer ${removing?.name ?? ""} ?`}
        description={<p>Il n&apos;aura plus accès à cette faculté dès sa prochaine page. Ses questions restent les siennes.</p>}
        confirmLabel="Retirer"
        destructive
        pending={pending}
        onConfirm={remove}
      />
    </Card>
  );
}
