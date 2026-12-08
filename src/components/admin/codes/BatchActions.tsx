"use client";

import Link from "next/link";
import { Ban, CalendarClock, Download, EllipsisVertical, Printer } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { extendBatchAction, revokeUnusedCodesAction } from "@/actions/admin/codes";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { batchExportHref, batchPrintPath } from "@/lib/admin/codes";
import { fieldErrorsOf } from "@/lib/auth/validation";
import { plural } from "@/lib/format";
import { extendBatchSchema } from "@/lib/validations/admin/codes";

interface BatchActionsProps {
  label: string | null;
  /** Codes that can still be redeemed (revoke target). */
  available: number;
  /** Codes never redeemed, expired or revoked included (extend target). */
  unused: number;
  defaultDay: string;
  minDay: string;
  maxDay: string;
}

/** Exporter, Imprimer, and ⋮ Prolonger / Révoquer les codes non utilisés. */
export function BatchActions({ label, available, unused, defaultDay, minDay, maxDay }: BatchActionsProps) {
  const { slug: faculty } = useFaculty();
  const [dialog, setDialog] = useState<"extend" | "revoke" | null>(null);
  const [pending, startTransition] = useTransition();

  function revoke() {
    startTransition(async () => {
      const result = await revokeUnusedCodesAction({ faculty, label });
      if (!result.success) return void toast.error(result.error);
      toast.success(result.data.count === 1 ? "1 code révoqué." : `${result.data.count} codes révoqués.`);
      setDialog(null);
    });
  }

  return (
    <>
      <Button asChild variant="outline">
        <a href={batchExportHref(faculty, label)} download>
          <Download /> Exporter (.csv)
        </a>
      </Button>
      <Button asChild>
        <Link href={batchPrintPath(faculty, label)}>
          <Printer /> Imprimer
        </Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Autres actions du lot">
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuItem disabled={unused === 0} onSelect={() => setDialog("extend")}>
            <CalendarClock /> Prolonger les codes non utilisés
          </DropdownMenuItem>
          <DropdownMenuItem disabled={available === 0} variant="destructive" onSelect={() => setDialog("revoke")}>
            <Ban /> Révoquer les codes non utilisés
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={dialog === "revoke"}
        onOpenChange={(open) => setDialog(open ? "revoke" : null)}
        title="Révoquer les codes non utilisés ?"
        description={
          <>
            <p>
              {available === 1 ? "1 code disponible sera refusé" : `${available} codes disponibles seront refusés`} dès maintenant, par exemple
              pour un lot perdu ou un vendeur parti.
            </p>
            <p>Les codes déjà activés et leurs abonnements ne changent pas. Tu pourras les rendre valables à nouveau avec « Prolonger ».</p>
          </>
        }
        confirmLabel={`Révoquer ${plural(available, "code")}`}
        destructive
        pending={pending}
        onConfirm={revoke}
      />

      {dialog === "extend" && (
        <ExtendDialog label={label} unused={unused} defaultDay={defaultDay} minDay={minDay} maxDay={maxDay} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

function ExtendDialog({ label, unused, defaultDay, minDay, maxDay, onClose }: Omit<BatchActionsProps, "available"> & { onClose: () => void }) {
  const { slug: faculty } = useFaculty();
  const [day, setDay] = useState(defaultDay);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = extendBatchSchema.safeParse({ label, deadlineDay: day });
    if (!parsed.success) return setError(fieldErrorsOf(parsed.error).deadlineDay?.[0] ?? "Choisis une date.");
    startTransition(async () => {
      const result = await extendBatchAction({ faculty, label, deadlineDay: day });
      if (!result.success) return setError(result.fieldErrors?.deadlineDay?.[0] ?? result.error);
      toast.success(result.data.count === 1 ? "1 code prolongé." : `${result.data.count} codes prolongés.`);
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Prolonger les codes non utilisés</DialogTitle>
            <DialogDescription>
              {unused === 1 ? "Le code non utilisé" : `Les ${unused} codes non utilisés`} de ce lot (expirés et révoqués compris) pourront être
              activés jusqu&apos;à cette date.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor={inputId}>Nouveau dernier jour pour activer</FieldLabel>
            <Input id={inputId} type="date" min={minDay} max={maxDay} value={day} onChange={(e) => setDay(e.target.value)} />
            <FieldDescription className="text-xs">Les codes déjà activés ne changent pas.</FieldDescription>
            <FieldError>{error}</FieldError>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Annuler
            </Button>
            <Button type="submit" loading={pending}>
              Prolonger
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
