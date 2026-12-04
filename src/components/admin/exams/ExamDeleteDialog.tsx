"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { deleteExamAction } from "@/actions/admin/exams";
import { BlockedDelete } from "@/components/admin/kit/BlockedDelete";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { useAdminFacultyPath, useFaculty } from "@/components/faculty/FacultyProvider";
import { examAdminLabel } from "@/lib/admin/exams";
import { plural } from "@/lib/format";
import { kindLabel } from "@/lib/sessions/filters";
import type { AdminExamRow } from "@/types/admin-exams";

export interface ExamBlocked {
  id: string;
  label: string;
  questions: number;
  cases: number;
  sessions: number;
}

/** What still points to an exam (soft-deleted questions included), from its row. */
export function examUsage(exam: AdminExamRow) {
  return { questions: exam.published + exam.drafts + exam.deleted, cases: exam.cases };
}

/** "Il contient 12 questions et 1 cas clinique." */
function reasonOf(b: ExamBlocked): string {
  const parts = [
    b.questions > 0 && plural(b.questions, "question"),
    b.cases > 0 && (b.cases > 1 ? `${b.cases} cas cliniques` : "1 cas clinique"),
    b.sessions > 0 && `${plural(b.sessions, "session")} d'étudiants`,
  ].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} et ${parts.at(-1)}` : parts[0];
  return `Il est lié à ${list}. Les questions supprimées comptent aussi : des sessions les contiennent.`;
}

export function ExamBlockedDelete({ blocked, showLink = true }: { blocked: ExamBlocked; showLink?: boolean }) {
  const adminPath = useAdminFacultyPath();
  return (
    <BlockedDelete
      title={`Impossible de supprimer « ${blocked.label} »`}
      reason={reasonOf(blocked)}
      links={showLink ? [{ href: adminPath(`/exams/${blocked.id}`), label: "Voir son contenu" }] : []}
    />
  );
}

interface ExamDeleteDialogProps {
  exam: AdminExamRow | null;
  onOpenChange: (open: boolean) => void;
  onBlocked: (blocked: ExamBlocked) => void;
  onDeleted: () => void;
}

/** Confirmation of the delete of an empty exam; the server re-checks and may refuse with counts. */
export function ExamDeleteDialog({ exam, onOpenChange, onBlocked, onDeleted }: ExamDeleteDialogProps) {
  const [pending, startTransition] = useTransition();
  const label = exam ? examAdminLabel(exam) : "";
  const { slug: faculty } = useFaculty();

  function remove() {
    if (!exam) return;
    startTransition(async () => {
      const result = await deleteExamAction({ faculty, id: exam.id });
      if (!result.success) return void toast.error(result.error);
      onOpenChange(false);
      if (!result.data.ok) return onBlocked({ id: exam.id, label, ...result.data });
      toast.success(`Examen « ${label} » supprimé.`);
      onDeleted();
    });
  }

  return (
    <ConfirmDialog
      open={exam !== null}
      onOpenChange={onOpenChange}
      title={`Supprimer « ${label} » ?`}
      description={`${exam ? kindLabel(exam.kind) : ""} · ${exam?.studyYearName ?? ""}. L'examen est vide : il disparaîtra de l'administration.`}
      confirmLabel="Supprimer"
      destructive
      pending={pending}
      onConfirm={remove}
    />
  );
}
