"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { undoImportAction } from "@/actions/admin/import";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { plural } from "@/lib/format";

export interface UndoTarget {
  id: string;
  questions: number;
  published: boolean;
}

interface UndoImportDialogProps {
  target: UndoTarget | null;
  onClose: () => void;
  onUndone?: () => void;
}

/** "Annuler l'import": everything it created goes to the trash (refused once a student answered). */
export function UndoImportDialog({ target, onClose, onUndone }: UndoImportDialogProps) {
  const { slug: faculty } = useFaculty();
  const [pending, startTransition] = useTransition();

  function confirm() {
    if (!target) return;
    startTransition(async () => {
      const result = await undoImportAction({ faculty, id: target.id });
      if (!result.success) return void toast.error(result.error);
      toast.success(`Import annulé : ${plural(result.data.questions, "question")} dans la corbeille.`);
      onClose();
      onUndone?.();
    });
  }

  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Annuler l'import ?"
      description={
        target && (
          <>
            <p>
              Les {plural(target.questions, "question")} de cet import et ses cas cliniques vont dans la corbeille
              {target.published ? " : les étudiants ne les verront plus" : ""}.
            </p>
            <p>Refusé si un étudiant a déjà répondu à l&apos;une d&apos;elles.</p>
          </>
        )
      }
      confirmLabel="Annuler l'import"
      destructive
      pending={pending}
      onConfirm={confirm}
    />
  );
}
