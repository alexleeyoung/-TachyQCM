import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { AssignExamsDialog, type AssignableExam } from "@/components/admin/team/AssignExamsDialog";
import { RequestsInbox } from "@/components/admin/team/RequestsInbox";
import { TeamTable } from "@/components/admin/team/TeamTable";
import { TeamWeeklyChart } from "@/components/admin/team/TeamWeeklyChart";
import { sortExamRows } from "@/lib/admin/exams";
import { TEAM_TABS, teamTabFrom, type TeamTab } from "@/lib/admin/team";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { examLabel } from "@/lib/sessions/exams";
import { first } from "@/lib/sessions/url";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getExamFormOptions, listFacultyExams } from "@/server/admin/exams";
import { countOpenRequests, getTeamPage, listRequests, listTeamMembers } from "@/server/admin/team";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Équipe" };

export default function TeamPage({ params, searchParams }: PageProps<"/admin/[faculty]/team">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="l'équipe" rows={5} />}>
      <TeamFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
function requestTime(): number {
  return Date.now();
}

/** Workspace part 5: the faculty's sub admins (T4, assignments T1) and their requests (T3). */
async function TeamFrame({ params, searchParams }: PageProps<"/admin/[faculty]/team">) {
  const [, faculty, query] = await Promise.all([requirePermission("structure.manage"), params.then((p) => resolveAdminFaculty(p.faculty)), searchParams]);
  const tab = teamTabFrom(first(query.tab));
  const openRequests = await countOpenRequests(faculty.id);
  const labels: Record<TeamTab, string> = { team: "Équipe", requests: openRequests > 0 ? `Demandes (${openRequests})` : "Demandes" };

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: adminFacultyPath(faculty.slug) }, { label: "Suivi" }, { label: "Équipe" }]}
      title={`Équipe · ${faculty.name}`}
      summary="Qui saisit quoi, ce que chacun a avancé, et ce qu'ils te demandent."
    >
      <UrlTabs tabs={TEAM_TABS} labels={labels} defaultTab="team" tab={tab}>
        <Suspense key={tab} fallback={<DataTableSkeleton label={tab === "team" ? "l'équipe" : "les demandes"} rows={5} />}>
          {tab === "team" ? <TeamContent facultyId={faculty.id} slug={faculty.slug} /> : <RequestsContent facultyId={faculty.id} slug={faculty.slug} />}
        </Suspense>
      </UrlTabs>
    </AdminPage>
  );
}

async function TeamContent({ facultyId, slug }: { facultyId: string; slug: string }) {
  const now = requestTime();
  const [page, team, options, rows] = await Promise.all([getTeamPage(facultyId, new Date(now)), listTeamMembers(facultyId), getExamFormOptions(facultyId), listFacultyExams(facultyId)]);
  // Newest exams first inside each module (the dialog lists one module at a time)
  const exams: AssignableExam[] = sortExamRows(rows, "year").map((r) => ({
    id: r.id,
    moduleId: r.moduleId,
    label: examLabel(r),
    questions: r.published + r.drafts,
    assignee: r.assignee ?? null,
  }));
  const assigned = rows.filter((r) => r.assignee && !r.assignee.doneAt).length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {plural(page.members.length, "sous-admin")} · {plural(assigned, "examen")} en cours de saisie
        </p>
        <AssignExamsDialog faculty={slug} team={team} options={options} exams={exams} />
      </div>
      <TeamTable faculty={slug} members={page.members} now={now} />
      {page.members.length > 0 && <TeamWeeklyChart members={page.members} weeks={page.weeks} />}
    </div>
  );
}

async function RequestsContent({ facultyId, slug }: { facultyId: string; slug: string }) {
  const now = requestTime();
  const [requests, options] = await Promise.all([listRequests(facultyId), getExamFormOptions(facultyId)]);
  return <RequestsInbox faculty={slug} requests={requests} options={options} now={now} />;
}
