import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CaseEditor } from "@/components/admin/cases/CaseEditor";
import { CaseEditorSkeleton } from "@/components/admin/cases/CaseEditorSkeleton";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { getNewCaseEditor } from "@/server/admin/cases";
import { contentImagesEnabled } from "@/server/admin/images";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Nouveau cas clinique" };

export default function NewCasePage({ params }: PageProps<"/admin/[faculty]/exams/[id]/cases/new">) {
  return (
    <Suspense fallback={<CaseEditorSkeleton />}>
      <NewCaseContent params={params} />
    </Suspense>
  );
}

async function NewCaseContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const [user, { faculty: slug, id }] = await Promise.all([requirePermission("question.create"), params]);
  const faculty = await resolveAdminFaculty(slug);
  // An exam of another faculty is not found here
  const data = await getNewCaseEditor(user, faculty.id, id);
  if (!data) notFound();
  return (
    <CaseEditor
      data={data}
      faculty={faculty.slug}
      imagesEnabled={contentImagesEnabled()}
      paths={{
        exam: adminFacultyPath(faculty.slug, `/exams/${id}`),
        caseBase: adminFacultyPath(faculty.slug, "/cases/"),
        questionBase: adminFacultyPath(faculty.slug, "/questions/"),
      }}
    />
  );
}
