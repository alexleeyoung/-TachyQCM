import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CaseEditor } from "@/components/admin/cases/CaseEditor";
import { CaseEditorSkeleton } from "@/components/admin/cases/CaseEditorSkeleton";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { getCaseEditor } from "@/server/admin/cases";
import { contentImagesEnabled } from "@/server/admin/images";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Cas clinique" };

export default function CasePage({ params }: PageProps<"/admin/[faculty]/cases/[id]">) {
  return (
    <Suspense fallback={<CaseEditorSkeleton />}>
      <CaseContent params={params} />
    </Suspense>
  );
}

async function CaseContent({ params }: { params: Promise<{ faculty: string; id: string }> }) {
  const [user, { faculty: slug, id }] = await Promise.all([requirePermission("question.create"), params]);
  const faculty = await resolveAdminFaculty(slug);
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
      paths={{
        exam: adminFacultyPath(faculty.slug, `/exams/${data.exam.id}`),
        caseBase: adminFacultyPath(faculty.slug, "/cases/"),
        questionBase: adminFacultyPath(faculty.slug, "/questions/"),
      }}
    />
  );
}
