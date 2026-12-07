import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { contentImagesEnabled } from "@/server/admin/images";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getNewQuestionEditor } from "@/server/admin/questions";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Nouvelle question" };

export default function NewQuestionPage({ params }: PageProps<"/admin/[faculty]/exams/[id]/questions/new">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <NewQuestionContent params={params} />
    </Suspense>
  );
}

async function NewQuestionContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const [user, { faculty: slug, id }] = await Promise.all([requirePermission("question.create"), params]);
  const faculty = await resolveAdminFaculty(slug);
  // An exam of another faculty is not found here
  const data = await getNewQuestionEditor(user, faculty.id, id);
  if (!data) notFound();
  return (
    <QuestionEditorClient
      data={data}
      faculty={faculty.slug}
      imagesEnabled={contentImagesEnabled()}
      paths={{
        exam: adminFacultyPath(faculty.slug, `/exams/${id}`),
        newQuestion: adminFacultyPath(faculty.slug, `/exams/${id}/questions/new`),
        questionBase: adminFacultyPath(faculty.slug, "/questions/"),
      }}
    />
  );
}
