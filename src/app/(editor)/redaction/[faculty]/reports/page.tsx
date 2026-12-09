import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { ReportFilters } from "@/components/admin/reports/ReportFilters";
import { ReportInbox } from "@/components/admin/reports/ReportInbox";
import { isTableFiltered } from "@/lib/admin/table-url";
import { keptReportParams, REPORT_TABS, reportStateFromParams, reportTabFromParams, reportTabLabels, type ReportTab } from "@/lib/admin/reports";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { first, type Params } from "@/lib/sessions/url";
import { getBankOptions } from "@/server/admin/question-bank";
import { getReportGroup, getReportTabCounts, listReportGroups, type InboxScope } from "@/server/admin/reports";
import { requireFacultyAccess } from "@/server/auth";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Signalements" };

type FacultyParams = Promise<{ faculty: string }>;

export default function EditorReportsPage({ params, searchParams }: PageProps<"/redaction/[faculty]/reports">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="tes signalements" rows={8} />}>
      <ReportsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFrame(params: FacultyParams, searchParams: Promise<Params>) {
  const [{ faculty: slug }, query] = await Promise.all([params, searchParams]);
  const { user, faculty } = await requireFacultyAccess("reports.handleOwn", slug);
  // The owner is always the logged-in staff member (never read from the URL)
  const scope: InboxScope = { ownerId: user.id };
  const [counts, options] = await Promise.all([getReportTabCounts(faculty.id, scope), getBankOptions(faculty.id)]);
  return { faculty, scope, query, counts, options, now: Date.now() };
}

/**
 * The admin inbox (part 12) on the reports of this staff member's own questions (workspace
 * part 3). Reports on other people's questions are neither listed nor accepted by the service.
 */
async function ReportsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { faculty, scope, query, counts, options, now } = await loadFrame(params, searchParams);
  const tab = reportTabFromParams(query);
  const state = reportStateFromParams(query);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: editorFacultyPath(faculty.slug) }, { label: "Signalements" }]}
      title="Signalements"
      summary={`Sur tes questions · ${plural(counts.open, "question")} avec des signalements ouverts · ${counts.suspect} suspecte${counts.suspect > 1 ? "s" : ""}`}
    >
      <ReportFilters tab={tab} options={options} levels={state.filters.level} workspace />
      <UrlTabs tabs={REPORT_TABS} labels={reportTabLabels(counts)} defaultTab="open" tab={tab} keep={keptReportParams(query)}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="tes signalements" rows={8} />}>
          <TabContent tab={tab} faculty={faculty} scope={scope} query={query} now={now} />
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

interface TabContentProps {
  tab: ReportTab;
  faculty: FacultySummary;
  scope: InboxScope;
  query: Params;
  now: number;
}

async function TabContent({ tab, faculty, scope, query, now }: TabContentProps) {
  const state = reportStateFromParams(query);
  const list = await listReportGroups(faculty.id, tab, state, scope);
  const asked = first(query.id) ?? null;
  const initialId = asked && list.groups.some((g) => g.questionId === asked) ? asked : (list.groups[0]?.questionId ?? null);
  const initialDetail = initialId ? await getReportGroup(faculty.id, initialId, scope) : null;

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
