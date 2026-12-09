import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, EyeOff } from "lucide-react";
import { Suspense } from "react";

import { ExamPreviewList } from "@/components/admin/exams/ExamPreviewList";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { examAdminLabel } from "@/lib/admin/exams";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { kindLabel } from "@/lib/sessions/filters";
import { getExamPreview } from "@/server/admin/exams";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Aperçu étudiant" };

export default function EditorExamPreviewPage({ params }: PageProps<"/redaction/[faculty]/exams/[id]/preview">) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <PreviewContent params={params} />
    </Suspense>
  );
}

/** The exam as students see it, without the answers (drafts outlined). */
async function PreviewContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const { faculty: slug, id } = await params;
  const { faculty } = await requireFacultyAccess("editor.access", slug);
  const preview = await getExamPreview(faculty.id, id);
  if (!preview) notFound();
  const { exam, items } = preview;
  const label = examAdminLabel(exam);
  const examHref = editorFacultyPath(faculty.slug, `/exams/${exam.id}`);

  return (
    <AdminPage
      breadcrumb={[
        { label: faculty.name, href: editorFacultyPath(faculty.slug) },
        { label: "Examens", href: editorFacultyPath(faculty.slug, "/exams") },
        { label, href: examHref },
        { label: "Aperçu" },
      ]}
      title="Aperçu étudiant"
      summary={`${label} · ${kindLabel(exam.kind)} · ${exam.studyYearName} · ${faculty.name}`}
      actions={
        <Button variant="outline" asChild>
          <Link href={examHref}>
            <ArrowLeft /> Retour à l&apos;examen
          </Link>
        </Button>
      }
    >
      <Alert>
        <EyeOff aria-hidden="true" />
        <AlertTitle>Lecture seule, sans les réponses</AlertTitle>
        <AlertDescription>
          {exam.drafts > 0
            ? `Les brouillons (${exam.drafts}) ont un cadre orange en pointillés : les étudiants ne les voient qu'une fois publiés par un admin.`
            : "Tout est publié : c'est exactement ce que voient les étudiants, une question à la fois."}
        </AlertDescription>
      </Alert>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">Cet examen n&apos;a encore aucune question.</p> : <ExamPreviewList items={items} />}
    </AdminPage>
  );
}

function PreviewSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;aperçu…</span>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-64 rounded-2xl" aria-hidden="true" />
      ))}
    </div>
  );
}
