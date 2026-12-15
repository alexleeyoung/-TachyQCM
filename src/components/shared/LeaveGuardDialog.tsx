"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useLeaveGuard } from "@/hooks/use-leave-guard";

interface LeaveGuardDialogProps {
  dirty: boolean;
  /** Saves the page; true when it worked (then the student goes where they clicked). */
  save: () => Promise<boolean>;
}

/** Centered alert, page blurred behind, when a link would leave a page with unsaved changes. */
export function LeaveGuardDialog({ dirty, save }: LeaveGuardDialogProps) {
  const guard = useLeaveGuard(dirty, save);
  return (
    <AlertDialog open={guard.target !== null} onOpenChange={(open) => !open && !guard.saving && guard.stay()}>
      <AlertDialogContent className="sm:max-w-md" overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Modifications non enregistrées</AlertDialogTitle>
          <AlertDialogDescription>Tu n&apos;as pas enregistré tes changements. Veux-tu les enregistrer avant de quitter la page ?</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={guard.saving}>Rester</AlertDialogCancel>
          <Button type="button" variant="outline" disabled={guard.saving} onClick={guard.leave}>
            Quitter sans enregistrer
          </Button>
          <Button type="button" loading={guard.saving} onClick={guard.saveAndLeave}>
            Enregistrer
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
