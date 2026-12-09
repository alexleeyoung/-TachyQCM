import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gift } from "lucide-react";
import { Suspense } from "react";

import { EntityHistory } from "@/components/admin/audit/EntityHistory";
import { CourseCoverageCard } from "@/components/admin/exams/CourseCoverageCard";
import { ExamActions } from "@/components/admin/exams/ExamActions";
import { ExamOutline } from "@/components/admin/exams/ExamOutline";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { SourceKindBadge } from "@/components/admin/kit/SourceKindBadge";
import { ExamAssignmentCard } from "@/components/admin/team/ExamAssignmentCard";
import { Skeleton } from "@/components/ui/skeleton";
import { examAdminLabel } from "@/lib/admin/exams";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getExamFormOptions, getExamOutline } from "@/server/admin/exams";
import { listTeamMembers } from "@/server/admin/team";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Examen" };

export default function ExamPage({ params }: PageProps<"/admin/[faculty]/exams/[id]">) {
  return (
    <Suspense fallback={<ExamPageSkeleton />}>
      <ExamContent params={params} />
    </Suspense>
  );
}

async function ExamContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const [user, { faculty: slug, id }] = await Promise.all([requirePermission("structure.manage"), params]);
  const faculty = await resolveAdminFaculty(slug);
  // An exam of another faculty is not found here
  const [outline, options, team] = await Promise.all([getExamOutline(faculty.id, id), getExamFormOptions(faculty.id), listTeamMembers(faculty.id)]);
  if (!outline) notFound();
  const { exam } = outline;
  const label = examAdminLabel(exam);

  return (
    <AdminPage
      breadcrumb={[
        { label: faculty.name, href: adminFacultyPath(faculty.slug) },
        { label: "Contenu" },
        { label: "Examens", href: adminFacultyPath(faculty.slug, "/exams") },
        { label },
      ]}
      title={label}
      summary={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SourceKindBadge kind={exam.kind} /> · {exam.studyYearName}
          {exam.isFreeSample && (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              · <Gift className="size-3.5" aria-hidden="true" /> Échantillon gratuit
            </span>
          )}
        </span>
      }
      actions={<ExamActions exam={exam} options={options} sessionsCount={outline.sessionsCount} />}
    >
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          {exam.published} publiée{exam.published > 1 ? "s" : ""}
        </span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
          {plural(exam.drafts, "brouillon")}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {exam.cases} cas clinique{exam.cases > 1 ? "s" : ""}
          {outline.sessionsCount > 0 && ` · dans ${plural(outline.sessionsCount, "session")} d'étudiants`}
        </span>
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ExamOutline
          examId={exam.id}
          items={outline.items}
          deleted={exam.deleted}
          viewer={{ id: user.id, role: user.role }}
          paths={{
            newQuestion: adminFacultyPath(faculty.slug, `/exams/${exam.id}/questions/new`),
            questionBase: adminFacultyPath(faculty.slug, "/questions/"),
            newCase: adminFacultyPath(faculty.slug, `/exams/${exam.id}/cases/new`),
            caseBase: adminFacultyPath(faculty.slug, "/cases/"),
          }}
        />
        <div className="grid gap-6">
          <ExamAssignmentCard faculty={faculty.slug} examId={exam.id} assignee={exam.assignee} team={team} />
          <CourseCoverageCard moduleName={exam.moduleName} courses={outline.courses} />
          <EntityHistory types={["exam"]} entityId={exam.id} />
        </div>
      </div>
    </AdminPage>
  );
}

function ExamPageSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;examen…</span>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <DataTableSkeleton label="le contenu" rows={8} />
        <Skeleton className="h-64 rounded-2xl" aria-hidden="true" />
      </div>
    </div>
  );
}
