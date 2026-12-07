import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { contentImagesEnabled } from "@/server/admin/images";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { findCaseExamId, getNewQuestionEditor } from "@/server/admin/questions";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Nouvelle question du cas" };

export default function NewCaseQuestionPage({ params }: PageProps<"/admin/[faculty]/cases/[id]/questions/new">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <NewCaseQuestionContent params={params} />
    </Suspense>
  );
}

async function NewCaseQuestionContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const [user, { faculty: slug, id }] = await Promise.all([requirePermission("question.create"), params]);
  const faculty = await resolveAdminFaculty(slug);
  // A case of another faculty (or deleted) is not found here
  const examId = await findCaseExamId(faculty.id, id);
  const data = examId ? await getNewQuestionEditor(user, faculty.id, examId, id) : null;
  if (!examId || !data) notFound();
  return (
    <QuestionEditorClient
      data={data}
      faculty={faculty.slug}
      imagesEnabled={contentImagesEnabled()}
      paths={{
        exam: adminFacultyPath(faculty.slug, `/exams/${examId}`),
        newQuestion: adminFacultyPath(faculty.slug, `/cases/${id}/questions/new`),
        questionBase: adminFacultyPath(faculty.slug, "/questions/"),
        clinicalCase: adminFacultyPath(faculty.slug, `/cases/${id}`),
      }}
    />
  );
}
