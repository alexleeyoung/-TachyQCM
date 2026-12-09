import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { questionEditorPaths } from "@/lib/work/paths";
import { contentImagesEnabled } from "@/server/admin/images";
import { findCaseExamId, getNewQuestionEditor } from "@/server/admin/questions";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Nouvelle question du cas" };

export default function EditorNewCaseQuestionPage({ params }: PageProps<"/redaction/[faculty]/cases/[id]/questions/new">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <NewCaseQuestionContent params={params} />
    </Suspense>
  );
}

async function NewCaseQuestionContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const { faculty: slug, id } = await params;
  const { user, faculty } = await requireFacultyAccess("question.create", slug);
  // A case of another faculty (or deleted) is not found here
  const examId = await findCaseExamId(faculty.id, id);
  const data = examId ? await getNewQuestionEditor(user, faculty.id, examId, id) : null;
  if (!examId || !data) notFound();
  return <QuestionEditorClient data={data} faculty={faculty.slug} imagesEnabled={contentImagesEnabled()} paths={questionEditorPaths("editor", faculty.slug, examId, id)} />;
}
