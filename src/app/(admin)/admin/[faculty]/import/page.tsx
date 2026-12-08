import type { Metadata } from "next";
import { Suspense } from "react";

import { ImportHistory } from "@/components/admin/import/ImportHistory";
import { ImportWizard } from "@/components/admin/import/ImportWizard";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { Skeleton } from "@/components/ui/skeleton";
import { examLabel } from "@/lib/sessions/exams";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { can } from "@/lib/permissions";
import { first, type Params } from "@/lib/sessions/url";
import { getExamFormOptions, listFacultyExams } from "@/server/admin/exams";
import { listImports } from "@/server/admin/import";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";
import type { ImportExamOption } from "@/types/admin-import";

export const metadata: Metadata = { title: "Import" };

type FacultyParams = Promise<{ faculty: string }>;

export default function ImportPage({ params, searchParams }: PageProps<"/admin/[faculty]/import">) {
  return (
    <Suspense fallback={<ImportSkeleton />}>
      <ImportFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function ImportSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;import…</span>
      <Skeleton className="h-14 w-72" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

async function ImportFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const [user, faculty] = await Promise.all([requirePermission("question.import"), params.then((p) => resolveAdminFaculty(p.faculty))]);
  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Contenu" }, { label: "Import" }]}
      title="Import"
      summary="Un examen entier depuis un fichier Excel ou CSV, vérifié ligne par ligne avant tout enregistrement."
    >
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <WizardSection facultyId={faculty.id} searchParams={searchParams} canPublish={can(user.role, "question.publish")} />
      </Suspense>
      <Suspense fallback={<DataTableSkeleton label="l'historique des imports" rows={3} />}>
        <HistorySection facultyId={faculty.id} />
      </Suspense>
    </AdminPage>
  );
}

async function WizardSection({ facultyId, searchParams, canPublish }: { facultyId: string; searchParams: Promise<Params>; canPublish: boolean }) {
  const [query, rows, formOptions] = await Promise.all([searchParams, listFacultyExams(facultyId), getExamFormOptions(facultyId)]);
  // By level, module, newest exam first
  const exams: ImportExamOption[] = [...rows]
    .sort((a, b) => a.studyYearOrder - b.studyYearOrder || a.moduleName.localeCompare(b.moduleName, "fr") || b.examYear - a.examYear)
    .map((e) => ({
      id: e.id,
      label: examLabel(e),
      studyYearName: e.studyYearName,
      moduleId: e.moduleId,
      moduleName: e.moduleName,
      questionsCount: e.published + e.drafts,
    }));
  const examId = first(query.exam) ?? null;
  return <ImportWizard exams={exams} formOptions={formOptions} initialExamId={exams.some((e) => e.id === examId) ? examId : null} canPublish={canPublish} />;
}

/** Outside the component: the request time is read once, not during render. */
async function loadHistory(facultyId: string) {
  const now = new Date();
  return { rows: await listImports(facultyId, now), now: now.getTime() };
}

async function HistorySection({ facultyId }: { facultyId: string }) {
  const { rows, now } = await loadHistory(facultyId);
  return <ImportHistory rows={rows} now={now} />;
}
