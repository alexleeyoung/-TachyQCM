import type { Metadata } from "next";
import { Suspense } from "react";

import { ExamsWorkbench } from "@/components/admin/exams/ExamsWorkbench";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { EXAM_TABLE, examsViewFromParams } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { plural } from "@/lib/format";
import { first, type Params } from "@/lib/sessions/url";
import { getExamCoverage, getExamFormOptions, listExamsAdmin } from "@/server/admin/exams";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Examens" };

export default function ExamsPage({ searchParams }: PageProps<"/admin/exams">) {
  return (
    <AdminPage
      breadcrumb={[{ label: "Contenu" }, { label: "Examens" }]}
      title="Examens"
      summary={
        <Suspense fallback="Module, source, année et période de chaque examen.">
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
  await requirePermission("structure.manage");
  const { totalAll, publishedAll } = await listExamsAdmin(tableStateFromParams({}, EXAM_TABLE));
  return `${plural(totalAll, "examen")} · ${publishedAll} question${publishedAll > 1 ? "s publiées" : " publiée"}`;
}

async function loadPage(searchParams: Promise<Params>) {
  await requirePermission("structure.manage");
  const params = await searchParams;
  return { params, options: await getExamFormOptions(), now: Date.now() };
}

async function ExamsContent({ searchParams }: { searchParams: Promise<Params> }) {
  const { params, options, now } = await loadPage(searchParams);
  const view = examsViewFromParams(params);

  if (view === "coverage") {
    const coverage = await getExamCoverage(options, first(params.module), first(params.source), new Date(now));
    return <ExamsWorkbench view="coverage" coverage={coverage} options={options} now={now} />;
  }

  const state = tableStateFromParams(params, EXAM_TABLE);
  const page = await listExamsAdmin(state);
  return <ExamsWorkbench view="table" page={page} size={state.size} options={options} now={now} />;
}
