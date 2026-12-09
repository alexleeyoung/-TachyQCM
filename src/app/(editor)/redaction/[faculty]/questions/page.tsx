import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { QuestionBankTable } from "@/components/admin/questions/QuestionBankTable";
import { SentBackList } from "@/components/admin/questions/SentBackList";
import { TrashTable } from "@/components/admin/questions/TrashTable";
import {
  activeSavedView,
  bankStateFromParams,
  EDITOR_BANK_TABS,
  EDITOR_VIEW_KEYS,
  editorBankTabFromParams,
  editorBankTabLabels,
  savedViews,
  type EditorBankTab,
} from "@/lib/admin/question-bank";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import type { Params } from "@/lib/sessions/url";
import { getBankOptions, getEditorBankCounts, listQuestionsAdmin } from "@/server/admin/question-bank";
import { requireFacultyAccess } from "@/server/auth";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Mes questions" };

type FacultyParams = Promise<{ faculty: string }>;

export default function MyQuestionsPage({ params, searchParams }: PageProps<"/redaction/[faculty]/questions">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="tes questions" rows={10} />}>
      <MyQuestionsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFrame(params: FacultyParams, searchParams: Promise<Params>) {
  const [{ faculty: slug }, query] = await Promise.all([params, searchParams]);
  const { user, faculty } = await requireFacultyAccess("question.editOwn", slug);
  const counts = await getEditorBankCounts(faculty.id, user.id);
  return { userId: user.id, faculty, query, counts, now: Date.now() };
}

/**
 * Everything this staff member typed in the faculty. The author is always the logged-in
 * user (given to the service, never read from the URL): `author=` in the URL changes nothing.
 */
async function MyQuestionsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { userId, faculty, query, counts, now } = await loadFrame(params, searchParams);
  const tab = editorBankTabFromParams(query);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: editorFacultyPath(faculty.slug) }, { label: "Mes questions" }]}
      title="Mes questions"
      summary={`${plural(counts.all, "question")} · ${counts.sentBack} renvoyée${counts.sentBack > 1 ? "s" : ""} · ${counts.trash} dans la corbeille`}
    >
      <UrlTabs tabs={EDITOR_BANK_TABS} labels={editorBankTabLabels(counts)} defaultTab="all" tab={tab}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="tes questions" rows={8} />}>
          <TabContent tab={tab} userId={userId} faculty={faculty} query={query} totalAll={counts.all} now={now} />
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

interface TabContentProps {
  tab: EditorBankTab;
  userId: string;
  faculty: FacultySummary;
  query: Params;
  totalAll: number;
  now: number;
}

async function TabContent({ tab, userId, faculty, query, totalAll, now }: TabContentProps) {
  const state = bankStateFromParams(query);
  const scope = { authorId: userId };
  if (tab === "sentBack") {
    const page = await listQuestionsAdmin(faculty.id, "sentBack", state, scope);
    return <SentBackList page={page} size={state.size} now={now} />;
  }
  if (tab === "trash") {
    const page = await listQuestionsAdmin(faculty.id, "trash", state, scope);
    return <TrashTable page={page} size={state.size} now={now} />;
  }

  const [page, options] = await Promise.all([listQuestionsAdmin(faculty.id, "all", state, scope), getBankOptions(faculty.id)]);
  return (
    <QuestionBankTable
      page={page}
      size={state.size}
      // Only their own questions here: no "Auteur" filter
      options={{ ...options, authors: [] }}
      views={savedViews(new Date(now), EDITOR_VIEW_KEYS)}
      activeView={activeSavedView(query, new Date(now), EDITOR_VIEW_KEYS)}
      totalAll={totalAll}
      now={now}
      canPublish={false}
      mine
    />
  );
}
