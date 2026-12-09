import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye } from "lucide-react";
import { Suspense } from "react";

import { CourseCoverageCard } from "@/components/admin/exams/CourseCoverageCard";
import { ExamOutline } from "@/components/admin/exams/ExamOutline";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { SourceKindBadge } from "@/components/admin/kit/SourceKindBadge";
import { AssignmentBanner } from "@/components/work/AssignmentBanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { examAdminLabel } from "@/lib/admin/exams";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { editorExamPaths } from "@/lib/work/paths";
import { getExamOutline } from "@/server/admin/exams";
import { requireFacultyAccess } from "@/server/auth";
import type { OutlineItem } from "@/types/admin-exams";

export const metadata: Metadata = { title: "Examen" };

export default function EditorExamPage({ params }: PageProps<"/redaction/[faculty]/exams/[id]">) {
  return (
    <Suspense fallback={<ExamPageSkeleton />}>
      <ExamContent params={params} />
    </Suspense>
  );
}

/** The viewer's own questions in the exam: "Tu as saisi 12 questions sur 18 · 3 brouillons". */
function ownCounts(items: OutlineItem[], userId: string) {
  const questions = items.flatMap((i) => (i.kind === "question" ? [i.question] : i.questions));
  const mine = questions.filter((q) => q.createdById === userId);
  return { total: questions.length, mine: mine.length, drafts: mine.filter((q) => q.status === "DRAFT").length };
}

/**
 * An exam in the workspace: everything already typed (others' items read-only with their
 * author), "+ Question" / "+ Cas" for new drafts. No publish, edit, delete, import or export.
 */
async function ExamContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const { faculty: slug, id } = await params;
  const { user, faculty } = await requireFacultyAccess("editor.access", slug);
  // An exam of another faculty is not found here
  const outline = await getExamOutline(faculty.id, id);
  if (!outline) notFound();
  const { exam } = outline;
  const label = examAdminLabel(exam);
  const counts = ownCounts(outline.items, user.id);

  return (
    <AdminPage
      breadcrumb={[
        { label: faculty.name, href: editorFacultyPath(faculty.slug) },
        { label: "Examens", href: editorFacultyPath(faculty.slug, "/exams") },
        { label },
      ]}
      title={label}
      summary={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SourceKindBadge kind={exam.kind} /> · {exam.studyYearName}
        </span>
      }
      actions={
        <Button variant="outline" asChild>
          <Link href={editorFacultyPath(faculty.slug, `/exams/${exam.id}/preview`)}>
            <Eye /> Aperçu étudiant
          </Link>
        </Button>
      }
    >
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
        <span>
          Tu as saisi {plural(counts.mine, "question")} sur {counts.total}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
          {plural(counts.drafts, "brouillon")}
        </span>
        <span className="text-muted-foreground">
          {exam.cases} cas clinique{exam.cases > 1 ? "s" : ""}
        </span>
      </p>
      <AssignmentBanner faculty={faculty.slug} examId={exam.id} assignee={exam.assignee} viewerId={user.id} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ExamOutline examId={exam.id} items={outline.items} deleted={exam.deleted} viewer={{ id: user.id, role: user.role }} paths={editorExamPaths(faculty.slug, exam.id)} />
        <CourseCoverageCard moduleName={exam.moduleName} courses={outline.courses} />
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
