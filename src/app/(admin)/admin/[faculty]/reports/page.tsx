import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { ReportFilters } from "@/components/admin/reports/ReportFilters";
import { ReportInbox } from "@/components/admin/reports/ReportInbox";
import { isTableFiltered } from "@/lib/admin/table-url";
import { keptReportParams, REPORT_TABS, reportStateFromParams, reportTabFromParams, reportTabLabels, type ReportTab } from "@/lib/admin/reports";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { first, type Params } from "@/lib/sessions/url";
import { getBankOptions } from "@/server/admin/question-bank";
import { getReportGroup, getReportTabCounts, listReportGroups } from "@/server/admin/reports";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Signalements" };

type FacultyParams = Promise<{ faculty: string }>;

export default function ReportsPage({ params, searchParams }: PageProps<"/admin/[faculty]/reports">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les signalements" rows={8} />}>
      <ReportsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFrame(params: FacultyParams, searchParams: Promise<Params>) {
  const [, faculty, query] = await Promise.all([
    requirePermission("reports.handleAny"),
    params.then((p) => resolveAdminFaculty(p.faculty)),
    searchParams,
  ]);
  const [counts, options] = await Promise.all([getReportTabCounts(faculty.id), getBankOptions(faculty.id)]);
  return { faculty, query, counts, options, now: Date.now() };
}

async function ReportsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { faculty, query, counts, options, now } = await loadFrame(params, searchParams);
  const tab = reportTabFromParams(query);
  const state = reportStateFromParams(query);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Suivi" }, { label: "Signalements" }]}
      title="Signalements"
      summary={`${plural(counts.open, "question")} avec des signalements ouverts · ${counts.suspect} suspecte${counts.suspect > 1 ? "s" : ""}`}
    >
      <ReportFilters tab={tab} options={options} levels={state.filters.level} />
      <UrlTabs tabs={REPORT_TABS} labels={reportTabLabels(counts)} defaultTab="open" tab={tab} keep={keptReportParams(query)}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="les signalements" rows={8} />}>
          <TabContent tab={tab} faculty={faculty} query={query} now={now} />
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

async function TabContent({ tab, faculty, query, now }: { tab: ReportTab; faculty: FacultySummary; query: Params; now: number }) {
  const state = reportStateFromParams(query);
  const list = await listReportGroups(faculty.id, tab, state);
  const asked = first(query.id) ?? null;
  const initialId = asked && list.groups.some((g) => g.questionId === asked) ? asked : (list.groups[0]?.questionId ?? null);
  const initialDetail = initialId ? await getReportGroup(faculty.id, initialId) : null;

  return (
    <ReportInbox
      // A new search or filter (or the way back from the editor) starts a fresh inbox
      key={JSON.stringify(query)}
      tab={tab}
      list={list}
      initialDetail={initialDetail}
      initialId={asked && asked === initialId ? asked : null}
      saved={first(query.saved) === "1"}
      filtered={isTableFiltered(state)}
      now={now}
    />
  );
}
