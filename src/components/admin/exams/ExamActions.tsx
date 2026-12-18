"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, EllipsisVertical, Eye, GraduationCap, Pencil, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ExamDeleteDialog, examUsage, type ExamBlocked } from "@/components/admin/exams/ExamDeleteDialog";
import { ExamFormSheet } from "@/components/admin/exams/ExamFormSheet";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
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
  /** Admins: every exam; sub admins: the ones they created (`canEditExam`). */
  canEdit: boolean;
}

/** Exam page header (admin panel and workspace): student preview, edit, ⋮ (student catalog, files, delete). */
export function ExamActions({ exam, options, sessionsCount, canEdit }: ExamActionsProps) {
  const router = useRouter();
  // The faculty of the URL: the student catalog link goes to its space
  const { slug: faculty, path } = useWorkPaths();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const usage = examUsage(exam);
  const deleteBlocked = usage.questions > 0 || usage.cases > 0 || sessionsCount > 0;

  function blockedMessage(b: ExamBlocked) {
    toast.error(`Impossible de supprimer : ${plural(b.questions, "question")}, ${b.cases} cas, ${plural(b.sessions, "session")}.`);
  }

  return (
    <>
      <Button variant="outline" asChild>
        <Link href={path(`/exams/${exam.id}/preview`)}>
          <Eye /> Aperçu étudiant
        </Link>
      </Button>
      {canEdit && (
        <Button variant="outline" onClick={() => setEditing(true)}>
          <Pencil /> Modifier
        </Button>
      )}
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
              <GraduationCap /> Catalogue étudiant : aucune question
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={path(`/import?exam=${encodeURIComponent(exam.id)}`)}>
              <Upload /> Importer un fichier
            </Link>
          </DropdownMenuItem>
          {exam.published > 0 && (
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
          {canEdit && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" disabled={deleteBlocked} onSelect={() => setDeleting(true)}>
                <Trash2 /> Supprimer l&apos;examen
              </DropdownMenuItem>
            </>
          )}
          {canEdit && deleteBlocked && (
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
        onDeleted={() => router.push(path("/exams"))}
      />
    </>
  );
}
