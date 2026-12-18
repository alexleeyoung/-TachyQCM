import type { Metadata } from "next";
import { Suspense } from "react";

import { ImportHistory } from "@/components/admin/import/ImportHistory";
import { ImportWizard } from "@/components/admin/import/ImportWizard";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { Skeleton } from "@/components/ui/skeleton";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { getExamFormOptions } from "@/server/admin/exams";
import { listImportExams, listImports } from "@/server/admin/import";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Import" };

type FacultyParams = Promise<{ faculty: string }>;

export default function EditorImportPage({ params, searchParams }: PageProps<"/redaction/[faculty]/import">) {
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

/**
 * The admin import wizard (part 8) for the workspace (part 4): the questions are live at
 * once; the history and the undo cover this staff member's imports only.
 */
async function ImportFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { user, faculty } = await requireFacultyAccess("question.importOwn", (await params).faculty);
  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: editorFacultyPath(faculty.slug) }, { label: "Import" }]}
      title="Import"
      summary="Un examen entier depuis un fichier Excel ou CSV, vérifié ligne par ligne. Tes questions sont publiées dès l'import."
    >
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <WizardSection facultyId={faculty.id} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<DataTableSkeleton label="tes imports" rows={3} />}>
        {/* Own imports only, admins visiting the workspace included (the full list is in /admin) */}
        <HistorySection facultyId={faculty.id} authorId={user.id} />
      </Suspense>
    </AdminPage>
  );
}

async function WizardSection({ facultyId, searchParams }: { facultyId: string; searchParams: Promise<Params> }) {
  const [query, exams, formOptions] = await Promise.all([searchParams, listImportExams(facultyId), getExamFormOptions(facultyId)]);
  const examId = first(query.exam) ?? null;
  return (
    <ImportWizard
      exams={exams}
      formOptions={formOptions}
      initialExamId={exams.some((e) => e.id === examId) ? examId : null}
    />
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadHistory(facultyId: string, authorId: string) {
  const now = new Date();
  return { rows: await listImports(facultyId, now, { authorId }), now: now.getTime() };
}

async function HistorySection({ facultyId, authorId }: { facultyId: string; authorId: string }) {
  const { rows, now } = await loadHistory(facultyId, authorId);
  return <ImportHistory rows={rows} now={now} mine />;
}
