import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { questionEditorPaths } from "@/lib/work/paths";
import { contentImagesEnabled } from "@/server/admin/images";
import { getQuestionForEdit } from "@/server/admin/questions";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Question" };

export default function EditorQuestionPage({ params }: PageProps<"/redaction/[faculty]/questions/[id]">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <QuestionContent params={params} />
    </Suspense>
  );
}

/** Own question: the editor. Someone else's: a read-only preview (`canEdit` false). */
async function QuestionContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const { faculty: slug, id } = await params;
  const { user, faculty } = await requireFacultyAccess("question.editOwn", slug);
  // A question of another faculty (or soft-deleted) is not found here
  const data = await getQuestionForEdit(user, faculty.id, id);
  if (!data?.question) notFound();
  return (
    <QuestionEditorClient
      // A new version (saved here or by someone else, then refreshed) remounts the editor on it
      key={data.question.updatedAt}
      data={data}
      faculty={faculty.slug}
      imagesEnabled={contentImagesEnabled()}
      paths={questionEditorPaths("editor", faculty.slug, data.exam.id, data.clinicalCase?.id ?? null)}
    />
  );
}
