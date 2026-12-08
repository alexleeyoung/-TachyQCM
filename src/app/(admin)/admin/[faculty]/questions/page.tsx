import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { QuestionBankTable } from "@/components/admin/questions/QuestionBankTable";
import { ReviewQueue } from "@/components/admin/questions/ReviewQueue";
import { TrashTable } from "@/components/admin/questions/TrashTable";
import { activeSavedView, BANK_TABS, bankStateFromParams, bankTabFromParams, bankTabLabels, savedViews, type BankTab } from "@/lib/admin/question-bank";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { can } from "@/lib/permissions";
import { first, type Params } from "@/lib/sessions/url";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getBankCounts, getBankOptions, getReviewQueue, listQuestionsAdmin } from "@/server/admin/question-bank";
import { requirePermission, type SessionUser } from "@/server/auth";
import type { FacultySummary } from "@/server/faculties";

export const metadata: Metadata = { title: "Questions" };

type FacultyParams = Promise<{ faculty: string }>;

export default function QuestionsPage({ params, searchParams }: PageProps<"/admin/[faculty]/questions">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les questions" rows={10} />}>
      <QuestionsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFrame(params: FacultyParams, searchParams: Promise<Params>) {
  const [user, faculty, query] = await Promise.all([
    requirePermission("question.editAny"),
    params.then((p) => resolveAdminFaculty(p.faculty)),
    searchParams,
  ]);
  const counts = await getBankCounts(faculty.id);
  return { user, faculty, query, counts, now: Date.now() };
}

async function QuestionsFrame({ params, searchParams }: { params: FacultyParams; searchParams: Promise<Params> }) {
  const { user, faculty, query, counts, now } = await loadFrame(params, searchParams);
  const tab = bankTabFromParams(query);

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Contenu" }, { label: "Questions" }]}
      title="Questions"
      summary={`${plural(counts.all, "question")} · ${counts.review} à relire · ${counts.trash} dans la corbeille`}
    >
      <UrlTabs tabs={BANK_TABS} labels={bankTabLabels(counts)} defaultTab="all" tab={tab}>
        <Suspense key={tab} fallback={<DataTableSkeleton label="les questions" rows={8} />}>
          <TabContent tab={tab} user={user} faculty={faculty} query={query} totalAll={counts.all} now={now} />
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

interface TabContentProps {
  tab: BankTab;
  user: SessionUser;
  faculty: FacultySummary;
  query: Params;
  totalAll: number;
  now: number;
}

async function TabContent({ tab, user, faculty, query, totalAll, now }: TabContentProps) {
  if (tab === "review") {
    const queue = await getReviewQueue(faculty.id, user.id, new Date(now));
    return <ReviewQueue queue={queue} initialId={first(query.id) ?? null} now={now} />;
  }

  const state = bankStateFromParams(query);
  if (tab === "trash") {
    const page = await listQuestionsAdmin(faculty.id, "trash", state);
    return <TrashTable page={page} size={state.size} now={now} />;
  }

  const [page, options] = await Promise.all([listQuestionsAdmin(faculty.id, "all", state), getBankOptions(faculty.id)]);
  return (
    <QuestionBankTable
      page={page}
      size={state.size}
      options={options}
      views={savedViews(new Date(now))}
      activeView={activeSavedView(query, new Date(now))}
      totalAll={totalAll}
      now={now}
      canPublish={can(user.role, "question.publish")}
    />
  );
}
