import type { Metadata } from "next";
import { Suspense } from "react";

import { ExamsWorkbench } from "@/components/admin/exams/ExamsWorkbench";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { EXAM_TABLE, examsViewFromParams } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { plural } from "@/lib/format";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { getExamCoverage, getExamFormOptions, listExamsAdmin } from "@/server/admin/exams";
import { requirePermission } from "@/server/auth";
import { getDefaultFaculty } from "@/server/faculties";

export const metadata: Metadata = { title: "Examens" };

export default function ExamsPage({ searchParams }: PageProps<"/admin/exams">) {
  return (
    <AdminPage
      breadcrumb={[{ label: "Contenu" }, { label: "Examens" }]}
      title="Examens"
      summary={
        <Suspense fallback="Module, type, année et période de chaque examen.">
          <ExamsSummary />
        </Suspense>
      }
    >
      <Suspense fallback={<DataTableSkeleton label="les examens" rows={8} />}>
        <ExamsContent searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function ExamsSummary() {
  // TODO(faculty-2): the faculty comes from the admin's faculty picker
  const [, faculty] = await Promise.all([requirePermission("structure.manage"), getDefaultFaculty()]);
  const { totalAll, publishedAll } = await listExamsAdmin(faculty.id, tableStateFromParams({}, EXAM_TABLE));
  return `${plural(totalAll, "examen")} · ${publishedAll} question${publishedAll > 1 ? "s publiées" : " publiée"}`;
}

async function loadPage(searchParams: Promise<Params>) {
  // TODO(faculty-2): the faculty comes from the admin's faculty picker
  const [, faculty, params] = await Promise.all([requirePermission("structure.manage"), getDefaultFaculty(), searchParams]);
  return { params, facultyId: faculty.id, options: await getExamFormOptions(faculty.id), now: Date.now() };
}

async function ExamsContent({ searchParams }: { searchParams: Promise<Params> }) {
  const { params, facultyId, options, now } = await loadPage(searchParams);
  const view = examsViewFromParams(params);

  if (view === "coverage") {
    const coverage = await getExamCoverage(options, first(params.module), oneOf(SOURCE_KINDS, [first(params.kind) ?? ""])[0], new Date(now));
    return <ExamsWorkbench view="coverage" coverage={coverage} options={options} now={now} />;
  }

  const state = tableStateFromParams(params, EXAM_TABLE);
  const page = await listExamsAdmin(facultyId, state);
  return <ExamsWorkbench view="table" page={page} size={state.size} options={options} now={now} />;
}
