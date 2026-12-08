"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, EllipsisVertical, Eye, GraduationCap, Pencil, Send, Trash2, Upload } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { publishExamDraftsAction } from "@/actions/admin/exams";
import { ExamDeleteDialog, examUsage, type ExamBlocked } from "@/components/admin/exams/ExamDeleteDialog";
import { ExamFormSheet } from "@/components/admin/exams/ExamFormSheet";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { useAdminFacultyPath, useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { examAdminLabel, studentCatalogHref } from "@/lib/admin/exams";
import { examExportHref } from "@/lib/admin/import/links";
import { plural } from "@/lib/format";
import type { AdminExamRow, ExamFormOptions } from "@/types/admin-exams";

interface ExamActionsProps {
  exam: AdminExamRow;
  options: ExamFormOptions;
  sessionsCount: number;
}

/** Exam page header: publish the drafts, student preview, edit, ⋮ (student catalog, delete). */
export function ExamActions({ exam, options, sessionsCount }: ExamActionsProps) {
  const router = useRouter();
  // The faculty of the URL: the student catalog link goes to its space
  const { slug: faculty } = useFaculty();
  const adminPath = useAdminFacultyPath();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishPending, startPublish] = useTransition();
  const usage = examUsage(exam);
  const deleteBlocked = usage.questions > 0 || usage.cases > 0 || sessionsCount > 0;

  function publish() {
    startPublish(async () => {
      const result = await publishExamDraftsAction({ faculty, id: exam.id, expectedCount: exam.drafts });
      if (!result.success) return void toast.error(result.error);
      setPublishing(false);
      toast.success(`${plural(result.data.published, "question")} publiée${result.data.published > 1 ? "s" : ""}.`);
    });
  }

  function blockedMessage(b: ExamBlocked) {
    toast.error(`Impossible de supprimer : ${plural(b.questions, "question")}, ${b.cases} cas, ${plural(b.sessions, "session")}.`);
  }

  return (
    <>
      {exam.drafts > 0 && (
        <Button onClick={() => setPublishing(true)}>
          <Send /> Publier {exam.drafts > 1 ? `les ${exam.drafts} brouillons` : "le brouillon"}
        </Button>
      )}
      <Button variant="outline" asChild>
        <Link href={adminPath(`/exams/${exam.id}/preview`)}>
          <Eye /> Aperçu étudiant
        </Link>
      </Button>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <Pencil /> Modifier
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label={`Plus d'actions pour ${examAdminLabel(exam)}`}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {exam.published > 0 ? (
            <DropdownMenuItem asChild>
              <Link href={studentCatalogHref(exam, faculty)}>
                <GraduationCap /> Voir dans le catalogue étudiant
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled>
              <GraduationCap /> Catalogue étudiant : aucune question publiée
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={adminPath(`/import?exam=${encodeURIComponent(exam.id)}`)}>
              <Upload /> Importer un fichier
            </Link>
          </DropdownMenuItem>
          {exam.published + exam.drafts > 0 && (
            <>
              <DropdownMenuItem asChild>
                <a href={examExportHref(faculty, exam.id, "xlsx")} download>
                  <Download /> Exporter (.xlsx)
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={examExportHref(faculty, exam.id, "csv")} download>
                  <Download /> Exporter (.csv)
                </a>
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={deleteBlocked} onSelect={() => setDeleting(true)}>
            <Trash2 /> Supprimer l&apos;examen
          </DropdownMenuItem>
          {deleteBlocked && (
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Seul un examen vide, jamais utilisé en session, peut être supprimé.
            </DropdownMenuLabel>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {editing && <ExamFormSheet target={{ mode: "edit", exam }} options={options} onClose={() => setEditing(false)} />}

      <ExamDeleteDialog
        exam={deleting ? exam : null}
        onOpenChange={setDeleting}
        onBlocked={blockedMessage}
        onDeleted={() => router.push(adminPath("/exams"))}
      />

      <ConfirmDialog
        open={publishing}
        onOpenChange={setPublishing}
        title={exam.drafts > 1 ? `Publier les ${exam.drafts} brouillons ?` : "Publier le brouillon ?"}
        description={
          <p>
            {exam.drafts > 1 ? `${exam.drafts} questions seront publiées et visibles` : "1 question sera publiée et visible"} par les étudiants de{" "}
            {exam.studyYearName}, dans le catalogue et les sessions. Relis-les d&apos;abord dans l&apos;aperçu étudiant.
          </p>
        }
        confirmLabel="Publier"
        pending={publishPending}
        onConfirm={publish}
      />
    </>
  );
}
