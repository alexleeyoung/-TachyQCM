import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CaseEditor } from "@/components/admin/cases/CaseEditor";
import { CaseEditorSkeleton } from "@/components/admin/cases/CaseEditorSkeleton";
import { caseEditorPaths } from "@/lib/work/paths";
import { getNewCaseEditor } from "@/server/admin/cases";
import { contentImagesEnabled } from "@/server/admin/images";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Nouveau cas clinique" };

export default function EditorNewCasePage({ params }: PageProps<"/redaction/[faculty]/exams/[id]/cases/new">) {
  return (
    <Suspense fallback={<CaseEditorSkeleton />}>
      <NewCaseContent params={params} />
    </Suspense>
  );
}

async function NewCaseContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const { faculty: slug, id } = await params;
  const { user, faculty } = await requireFacultyAccess("question.create", slug);
  // An exam of another faculty is not found here
  const data = await getNewCaseEditor(user, faculty.id, id);
  if (!data) notFound();
  return <CaseEditor data={data} faculty={faculty.slug} imagesEnabled={contentImagesEnabled()} paths={caseEditorPaths("editor", faculty.slug, id)} />;
}
