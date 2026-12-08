import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { EntityHistory } from "@/components/admin/audit/EntityHistory";
import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { reportsBackPath } from "@/lib/admin/reports";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { contentImagesEnabled } from "@/server/admin/images";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getQuestionForEdit } from "@/server/admin/questions";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Question" };

export default function EditQuestionPage({ params, searchParams }: PageProps<"/admin/[faculty]/questions/[id]">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <EditQuestionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditQuestionContent({ params, searchParams }: { params: Promise<{ faculty: string; id: string }>; searchParams: Promise<Params> }) {
  const [user, { faculty: slug, id }, query] = await Promise.all([requirePermission("question.editOwn"), params, searchParams]);
  // Opened from the review queue or the reports inbox ("Modifier"): saving comes back to it, on this question
  const from = first(query.from);
  const faculty = await resolveAdminFaculty(slug);
  // A question of another faculty (or soft-deleted) is not found here
  const data = await getQuestionForEdit(user, faculty.id, id);
  if (!data?.question) notFound();
  const examId = data.exam.id;
  const caseId = data.clinicalCase?.id;
  return (
    <>
      {/* A new version (saved here or by someone else, then refreshed) remounts the editor on it */}
      <QuestionEditorClient
        key={data.question.updatedAt}
        data={data}
        faculty={faculty.slug}
        imagesEnabled={contentImagesEnabled()}
        paths={{
          exam: adminFacultyPath(faculty.slug, `/exams/${examId}`),
          // Inside a case, "Enregistrer et suivante" stays in the case
          newQuestion: caseId ? adminFacultyPath(faculty.slug, `/cases/${caseId}/questions/new`) : adminFacultyPath(faculty.slug, `/exams/${examId}/questions/new`),
          questionBase: adminFacultyPath(faculty.slug, "/questions/"),
          clinicalCase: caseId ? adminFacultyPath(faculty.slug, `/cases/${caseId}`) : undefined,
          back:
            from === "review"
              ? { href: adminFacultyPath(faculty.slug, `/questions?tab=review&id=${encodeURIComponent(id)}`), label: "File à relire" }
              : from === "reports"
                ? { href: reportsBackPath(faculty.slug, id), label: "Signalements" }
                : undefined,
        }}
      />
      <EntityHistory types={["question", "question_report"]} entityId={id} className="mx-auto mt-6 w-full max-w-7xl" />
    </>
  );
}
