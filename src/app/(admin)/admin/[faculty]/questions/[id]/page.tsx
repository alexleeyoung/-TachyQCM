import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { contentImagesEnabled } from "@/server/admin/images";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getQuestionForEdit } from "@/server/admin/questions";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Question" };

export default function EditQuestionPage({ params }: PageProps<"/admin/[faculty]/questions/[id]">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <EditQuestionContent params={params} />
    </Suspense>
  );
}

async function EditQuestionContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const [user, { faculty: slug, id }] = await Promise.all([requirePermission("question.editOwn"), params]);
  const faculty = await resolveAdminFaculty(slug);
  // A question of another faculty (or soft-deleted) is not found here
  const data = await getQuestionForEdit(user, faculty.id, id);
  if (!data?.question) notFound();
  const examId = data.exam.id;
  const caseId = data.clinicalCase?.id;
  return (
    // A new version (saved here or by someone else, then refreshed) remounts the editor on it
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
      }}
    />
  );
}
