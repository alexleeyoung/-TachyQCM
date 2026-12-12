import type { Metadata } from "next";
import { Suspense } from "react";

import { CommentFilters } from "@/components/admin/comments/CommentFilters";
import { CommentInbox } from "@/components/admin/comments/CommentInbox";
import { ProfileReportsPanel } from "@/components/admin/comments/ProfileReportsPanel";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { isTableFiltered } from "@/lib/admin/table-url";
import {
  commentStateFromParams,
  INBOX_TABS,
  inboxTabFromParams,
  inboxTabLabels,
  keptCommentParams,
  queueSummary,
  type InboxTab,
} from "@/lib/comments/moderation";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { getBankOptions } from "@/server/admin/question-bank";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";
import { countReportedProfiles, listReportedProfiles } from "@/server/profiles";
import { getCommentDetail, getCommentTabCounts, listCommentQueue } from "@/server/comments-moderation";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Commentaires" };

type FacultyParams = Promise<{ faculty: string }>;

export default function CommentsPage({ params, searchParams }: PageProps<"/admin/[faculty]/comments">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les commentaires" rows={8} />}>
      <CommentsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFrame(params: FacultyParams, searchParams: Promise<Params>) {
  const [, faculty, query] = await Promise.all([
    requirePermission("comments.moderate"),
    params.then((p) => resolveAdminFaculty(p.faculty)),
    searchParams,
  ]);
  const [comments, profiles, options] = await Promise.all([getCommentTabCounts(faculty.id), countReportedProfiles(faculty.id), getBankOptions(faculty.id)]);
  return { faculty, query, counts: { ...comments, profiles }, options, now: Date.now() };
}

async function CommentsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { faculty, query, counts, options, now } = await loadFrame(params, searchParams);
  const tab = inboxTabFromParams(query);
  const state = commentStateFromParams(query);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Suivi" }, { label: "Commentaires" }]}
      title="Commentaires"
      summary={queueSummary(counts)}
      // One column: the four tabs would otherwise widen the page at 375px
      className="grid-cols-1"
    >
      {tab !== "profiles" && <CommentFilters tab={tab} options={options} levels={state.filters.level} modules={state.filters.module} />}
      <UrlTabs tabs={INBOX_TABS} labels={inboxTabLabels(counts)} defaultTab="reported" tab={tab} keep={keptCommentParams(query)}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="les commentaires" rows={8} />}>
          <TabContent tab={tab} faculty={faculty} query={query} now={now} />
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

async function TabContent({ tab, faculty, query, now }: { tab: InboxTab; faculty: FacultySummary; query: Params; now: number }) {
  if (tab === "profiles") return <ProfileReportsPanel profiles={await listReportedProfiles(faculty.id)} now={now} />;
  const state = commentStateFromParams(query);
  const list = await listCommentQueue(faculty.id, tab, state);
  const asked = first(query.id) ?? null;
  const initialId = asked && list.items.some((c) => c.id === asked) ? asked : (list.items[0]?.id ?? null);
  const initialDetail = initialId ? await getCommentDetail(faculty.id, initialId) : null;

  return (
    <CommentInbox
      // A new search or filter starts a fresh inbox
      key={JSON.stringify(query)}
      tab={tab}
      list={list}
      initialDetail={initialDetail}
      initialId={asked && asked === initialId ? asked : null}
      filtered={isTableFiltered(state)}
      now={now}
    />
  );
}
