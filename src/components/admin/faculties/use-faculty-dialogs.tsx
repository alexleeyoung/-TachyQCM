"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { deleteFacultyAction, setFacultyActiveAction } from "@/actions/admin/faculties";
import { FacultySheet, type FacultySheetTarget } from "@/components/admin/faculties/FacultySheet";
import { BlockedDelete } from "@/components/admin/kit/BlockedDelete";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { describeCounts } from "@/lib/admin/courses";
import { canDeleteFaculty, type FacultyUsage } from "@/lib/admin/faculties";
import { ADMIN_FACULTIES_PATH } from "@/lib/faculty/paths";
import type { AdminFacultyRow } from "@/types/admin-faculties";

export function usageText(u: FacultyUsage): string {
  return describeCounts([
    [u.modules, "module"],
    [u.subscriptions, "abonnement"],
    [u.codes, "code"],
    [u.payments, "paiement"],
    [u.receipts, "reçu"],
    [u.sessions, "session"],
  ]);
}

function subscribersNote(count: number): string {
  if (count === 0) return "Personne n'y est abonné en ce moment.";
  if (count === 1) return "Son abonné actuel garde l'accès à ses pages jusqu'à l'expiration.";
  return `Ses ${count} abonnés actuels gardent l'accès à leurs pages jusqu'à l'expiration.`;
}

/**
 * Create / edit sheet, hide confirmation (A8, with the subscribers it affects), delete
 * confirmation or `BlockedDelete` (A3). Shared by the "Facultés" tab and the faculty page.
 */
interface FacultyDialogsOptions {
  emblemUploads: boolean;
  /** After a delete from the faculty page, go back to the list. */
  afterDelete?: "list";
  /** A sheet open from the first render (`?new=1`, `?edit=1`). */
  initialSheet?: FacultySheetTarget | null;
}

export function useFacultyDialogs({ emblemUploads, afterDelete, initialSheet = null }: FacultyDialogsOptions) {
  const router = useRouter();
  const [sheet, setSheet] = useState<FacultySheetTarget | null>(initialSheet);
  const [hiding, setHiding] = useState<AdminFacultyRow | null>(null);
  const [deleting, setDeleting] = useState<AdminFacultyRow | null>(null);
  const [blocked, setBlocked] = useState<{ name: string; usage: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function setActive(faculty: AdminFacultyRow, isActive: boolean) {
    startTransition(async () => {
      const result = await setFacultyActiveAction({ id: faculty.id, isActive });
      if (!result.success) return void toast.error(result.error);
      toast.success(isActive ? `${faculty.name} est visible.` : `${faculty.name} est masquée.`);
      setHiding(null);
    });
  }

  function askDelete(faculty: AdminFacultyRow) {
    setBlocked(null);
    // The list already knows the counts; the server checks them again
    if (!canDeleteFaculty(faculty.usage)) return setBlocked({ name: faculty.name, usage: usageText(faculty.usage) });
    setDeleting(faculty);
  }

  function remove(faculty: AdminFacultyRow) {
    startTransition(async () => {
      const result = await deleteFacultyAction({ id: faculty.id });
      if (!result.success) return void toast.error(result.error);
      setDeleting(null);
      if (!result.data.ok) return setBlocked({ name: faculty.name, usage: usageText(result.data) });
      toast.success(`${faculty.name} est supprimée.`);
      if (afterDelete === "list") router.push(ADMIN_FACULTIES_PATH);
    });
  }

  const dialogs = (
    <>
      {sheet && (
        <FacultySheet
          key={sheet.mode === "edit" ? sheet.faculty.id : "create"}
          target={sheet}
          emblemUploads={emblemUploads}
          onClose={() => setSheet(null)}
        />
      )}
      <ConfirmDialog
        open={hiding !== null}
        onOpenChange={(open) => !open && setHiding(null)}
        title={`Masquer ${hiding?.name ?? ""} ?`}
        description={
          <>
            <p>
              Elle passe en « Bientôt » sur le sélecteur de faculté (avec « Me prévenir »), sa page publique et le plan du site la
              retirent, et plus rien n&apos;y est vendu.
</p>
            <p>{hiding && subscribersNote(hiding.activeSubscribers)}</p>
          </>
        }
        confirmLabel="Masquer"
        pending={pending}
        onConfirm={() => hiding && setActive(hiding, false)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Supprimer ${deleting?.name ?? ""} ?`}
        description="Elle est vide : ses années ouvertes, les visites et les personnes intéressées sont supprimées avec elle. C'est définitif."
        confirmLabel="Supprimer"
        destructive
        typeToConfirm={deleting?.name}
        pending={pending}
        onConfirm={() => deleting && remove(deleting)}
      />
    </>
  );

  const blockedAlert = blocked && (
    <BlockedDelete
      title={`Impossible de supprimer ${blocked.name}`}
      reason={`Ses années sont liées à ${blocked.usage}. Masque-la plutôt : rien de ce qu'un étudiant a payé ne disparaît.`}
    />
  );

  return {
    create: () => setSheet({ mode: "create" }),
    edit: (faculty: AdminFacultyRow) => setSheet({ mode: "edit", faculty }),
    hide: (faculty: AdminFacultyRow) => setHiding(faculty),
    show: (faculty: AdminFacultyRow) => setActive(faculty, true),
    askDelete,
    dialogs,
    blockedAlert,
  };
}
