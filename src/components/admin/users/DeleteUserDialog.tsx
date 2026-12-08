"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { deleteUserAction } from "@/actions/admin/users";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { USERS_PATH, deletionSummary } from "@/lib/admin/users";
import type { DeletionCounts } from "@/types/admin-users";

interface DeleteUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: { id: string; email: string };
  counts: DeletionCounts;
}

/** Irreversible: the email must be typed. Lists what goes and what stays. */
export function DeleteUserDialog({ open, onOpenChange, user, counts }: DeleteUserDialogProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const summary = deletionSummary(counts);

  function confirm() {
    startTransition(async () => {
      const result = await deleteUserAction({ userId: user.id, email: user.email });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(`Compte ${result.data.email} supprimé.`);
      router.replace(USERS_PATH);
    });
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Supprimer ce compte ?"
      destructive
      pending={pending}
      confirmLabel="Supprimer le compte"
      typeToConfirm={user.email}
      onConfirm={confirm}
      description={
        <>
          <p>C&apos;est définitif. L&apos;étudiant ne pourra plus se connecter avec ce compte.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="font-medium text-foreground">Supprimé</p>
              <ul className="list-disc pl-4">
                {summary.deleted.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-medium text-foreground">Gardé</p>
              <ul className="list-disc pl-4">
                {summary.kept.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      }
    />
  );
}
