import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CaseEditor } from "@/components/admin/cases/CaseEditor";
import { CaseEditorSkeleton } from "@/components/admin/cases/CaseEditorSkeleton";
import { caseEditorPaths } from "@/lib/work/paths";
import { getCaseEditor } from "@/server/admin/cases";
import { contentImagesEnabled } from "@/server/admin/images";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Cas clinique" };

export default function EditorCasePage({ params }: PageProps<"/redaction/[faculty]/cases/[id]">) {
  return (
    <Suspense fallback={<CaseEditorSkeleton />}>
      <CaseContent params={params} />
    </Suspense>
  );
}

/** Own case: editable. Someone else's (or an admin's): read-only (`canEdit` false). */
async function CaseContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const { faculty: slug, id } = await params;
  const { user, faculty } = await requireFacultyAccess("question.create", slug);
  // A case of another faculty (or deleted) is not found here
  const data = await getCaseEditor(user, faculty.id, id);
  if (!data?.clinicalCase) notFound();
  const { clinicalCase } = data;
  return (
    <CaseEditor
      // A saved version remounts the form on it (its `expected` values move with it)
      key={JSON.stringify([clinicalCase.statement, clinicalCase.imageUrl, clinicalCase.imageAlt])}
      data={data}
      faculty={faculty.slug}
      imagesEnabled={contentImagesEnabled()}
      paths={caseEditorPaths("editor", faculty.slug, data.exam.id)}
    />
  );
}
