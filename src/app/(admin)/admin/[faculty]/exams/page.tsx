import type { Metadata } from "next";
import { Suspense } from "react";

import { ExamsWorkbench } from "@/components/admin/exams/ExamsWorkbench";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { EXAM_TABLE, examsViewFromParams } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getExamCoverage, getExamFormOptions, listExamsAdmin } from "@/server/admin/exams";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Examens" };

type FacultyParams = Promise<{ faculty: string }>;

export default function ExamsPage({ params, searchParams }: PageProps<"/admin/[faculty]/exams">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les examens" rows={8} />}>
      <ExamsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ExamsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const [, faculty] = await Promise.all([requirePermission("structure.manage"), params.then((p) => resolveAdminFaculty(p.faculty))]);
  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Contenu" }, { label: "Examens" }]}
      title="Examens"
      summary={
        <Suspense fallback="Module, type, année et période de chaque examen.">
          <ExamsSummary facultyId={faculty.id} />
        </Suspense>
      }
    >
      <Suspense fallback={<DataTableSkeleton label="les examens" rows={8} />}>
        <ExamsContent facultyId={faculty.id} searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function ExamsSummary({ facultyId }: { facultyId: string }) {
  const { totalAll, publishedAll } = await listExamsAdmin(facultyId, tableStateFromParams({}, EXAM_TABLE));
  return `${plural(totalAll, "examen")} · ${publishedAll} question${publishedAll > 1 ? "s publiées" : " publiée"}`;
}

/** Outside the component: the request time is read once, not during render. */
async function loadContent(facultyId: string, searchParams: Promise<Params>) {
  const [params, options] = await Promise.all([searchParams, getExamFormOptions(facultyId)]);
  return { params, options, now: Date.now() };
}

async function ExamsContent({ facultyId, searchParams }: { facultyId: string; searchParams: Promise<Params> }) {
  const { params, options, now } = await loadContent(facultyId, searchParams);
  const view = examsViewFromParams(params);

  if (view === "coverage") {
    const coverage = await getExamCoverage(options, first(params.module), oneOf(SOURCE_KINDS, [first(params.kind) ?? ""])[0], new Date(now));
    return <ExamsWorkbench view="coverage" coverage={coverage} options={options} now={now} />;
  }

  const state = tableStateFromParams(params, EXAM_TABLE);
  const page = await listExamsAdmin(facultyId, state);
  return <ExamsWorkbench view="table" page={page} size={state.size} options={options} now={now} />;
}
