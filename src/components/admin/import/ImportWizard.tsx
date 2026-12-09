"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { ExamStep } from "@/components/admin/import/ExamStep";
import { FileStep } from "@/components/admin/import/FileStep";
import { ImportDone } from "@/components/admin/import/ImportDone";
import { ImportStepper, type ImportStepKey } from "@/components/admin/import/ImportStepper";
import { PreviewStep } from "@/components/admin/import/PreviewStep";
import type { CommitImportResult, ImportExamOption, ImportFilePreview } from "@/types/admin-import";
import type { ExamFormOptions } from "@/types/admin-exams";

interface ImportWizardProps {
  exams: ImportExamOption[];
  /** The "Nouvel examen" form's options; null: existing exams only (sub admins). */
  formOptions: ExamFormOptions | null;
  initialExamId: string | null;
  /** "Importer et publier" (admins); otherwise drafts, optionally sent to review. */
  canPublish: boolean;
  /** "Créer le cours" on unknown courses (admins); otherwise "Demande-le à un admin". */
  canCreateCourse: boolean;
}

/** ① Examen → ② Fichier → ③ Vérification → Importé ✓. Nothing is saved before the last button. */
export function ImportWizard({ exams, formOptions, initialExamId, canPublish, canCreateCourse }: ImportWizardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [examId, setExamId] = useState<string | null>(initialExamId);
  const [preview, setPreview] = useState<ImportFilePreview | null>(null);
  const [done, setDone] = useState<CommitImportResult | null>(null);
  const exam = exams.find((e) => e.id === examId) ?? null;

  const step: ImportStepKey = done ? "done" : preview ? "check" : examId ? "file" : "exam";

  function chooseExam(id: string | null) {
    setExamId(id);
    setPreview(null);
    setDone(null);
    // The chosen exam stays in the URL (refresh, link from the exam page)
    router.replace(id ? `${pathname}?exam=${encodeURIComponent(id)}` : pathname, { scroll: false });
  }

  function restart() {
    setPreview(null);
    setDone(null);
  }

  return (
    <section aria-label="Importer un fichier" className="grid gap-5">
      <ImportStepper step={step} />
      <ExamStep exams={exams} exam={exam} examId={examId} formOptions={formOptions} locked={preview !== null && !done} onChoose={chooseExam} />
      {examId && !preview && !done && <FileStep examId={examId} exam={exam} onPreview={setPreview} />}
      {examId && preview && !done && (
        <PreviewStep
          key={`${preview.fileName}-${preview.examId}`}
          initial={preview}
          exam={exam}
          canPublish={canPublish}
          canCreateCourse={canCreateCourse}
          onCancel={restart}
          onDone={setDone}
        />
      )}
      {done && <ImportDone result={done} exam={exam} canPublish={canPublish} onAnother={restart} />}
    </section>
  );
}
