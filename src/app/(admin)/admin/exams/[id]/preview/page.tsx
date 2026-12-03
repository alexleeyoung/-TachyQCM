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
import { getExamPreview } from "@/server/admin/exams";
import { requirePermission } from "@/server/auth";
import { kindLabel } from "@/lib/sessions/filters";

export const metadata: Metadata = { title: "Aperçu étudiant" };

export default function ExamPreviewPage({ params }: PageProps<"/admin/exams/[id]/preview">) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <PreviewContent params={params} />
    </Suspense>
  );
}

async function PreviewContent({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("structure.manage");
  const { id } = await params;
  const preview = await getExamPreview(id);
  if (!preview) notFound();
  const { exam, items } = preview;
  const label = examAdminLabel(exam);

  return (
    <AdminPage
      breadcrumb={[{ label: "Contenu" }, { label: "Examens", href: "/admin/exams" }, { label, href: `/admin/exams/${exam.id}` }, { label: "Aperçu" }]}
      title="Aperçu étudiant"
      summary={`${label} · ${kindLabel(exam.kind)} · ${exam.studyYearName}`}
      actions={
        <Button variant="outline" asChild>
          <Link href={`/admin/exams/${exam.id}`}>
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
            ? `Les brouillons (${exam.drafts}) ont un cadre orange en pointillés : les étudiants ne les voient pas encore.`
            : "Tout est publié : c'est exactement ce que voient les étudiants, une question à la fois."}
        </AlertDescription>
      </Alert>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Cet examen n&apos;a encore aucune question.</p>
      ) : (
        <ExamPreviewList items={items} />
      )}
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
