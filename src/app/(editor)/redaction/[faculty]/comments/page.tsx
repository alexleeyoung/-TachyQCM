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
import { editorFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { getBankOptions } from "@/server/admin/question-bank";
import { requireFacultyAccess } from "@/server/auth";
import { countReportedProfiles, listReportedProfiles } from "@/server/profiles";
import { getCommentDetail, getCommentTabCounts, listCommentQueue, type ModerationScope } from "@/server/comments-moderation";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Commentaires" };

type FacultyParams = Promise<{ faculty: string }>;

export default function EditorCommentsPage({ params, searchParams }: PageProps<"/redaction/[faculty]/comments">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les commentaires" rows={8} />}>
      <CommentsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFrame(params: FacultyParams, searchParams: Promise<Params>) {
  const [{ faculty: slug }, query] = await Promise.all([params, searchParams]);
  const { user, faculty } = await requireFacultyAccess("comments.moderateOwn", slug);
  // The owner is always the logged-in staff member (never read from the URL)
  const scope: ModerationScope = { ownerId: user.id };
  // Profiles (part 6) are moderated by every sub admin of the faculty, not only on their own questions
  const [comments, profiles, options] = await Promise.all([getCommentTabCounts(faculty.id, scope), countReportedProfiles(faculty.id), getBankOptions(faculty.id)]);
  return { faculty, scope, query, counts: { ...comments, profiles }, options, now: Date.now() };
}

/** The admin comments inbox on the comments of this staff member's own questions (comments part 2). */
async function CommentsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { faculty, scope, query, counts, options, now } = await loadFrame(params, searchParams);
  const tab = inboxTabFromParams(query);
  const state = commentStateFromParams(query);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: editorFacultyPath(faculty.slug) }, { label: "Commentaires" }]}
      title="Commentaires"
      summary={`Sur tes questions · ${queueSummary(counts)}`}
      // One column: the four tabs would otherwise widen the page at 375px
      className="grid-cols-1"
    >
      {tab !== "profiles" && <CommentFilters tab={tab} options={options} levels={state.filters.level} modules={state.filters.module} />}
      <UrlTabs tabs={INBOX_TABS} labels={inboxTabLabels(counts)} defaultTab="reported" tab={tab} keep={keptCommentParams(query)}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="les commentaires" rows={8} />}>
          <TabContent tab={tab} faculty={faculty} scope={scope} query={query} now={now} />
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

interface TabContentProps {
  tab: InboxTab;
  faculty: FacultySummary;
  scope: ModerationScope;
  query: Params;
  now: number;
}

async function TabContent({ tab, faculty, scope, query, now }: TabContentProps) {
  if (tab === "profiles") return <ProfileReportsPanel profiles={await listReportedProfiles(faculty.id)} now={now} />;
  const state = commentStateFromParams(query);
  const list = await listCommentQueue(faculty.id, tab, state, scope);
  const asked = first(query.id) ?? null;
  const initialId = asked && list.items.some((c) => c.id === asked) ? asked : (list.items[0]?.id ?? null);
  const initialDetail = initialId ? await getCommentDetail(faculty.id, initialId, scope) : null;

  return (
    <CommentInbox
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
