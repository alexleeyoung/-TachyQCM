import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { QuestionEditorClient, QuestionEditorSkeleton } from "@/components/questions/editor/QuestionEditor";
import { reportsBackPath } from "@/lib/admin/reports";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { questionEditorPaths } from "@/lib/work/paths";
import { contentImagesEnabled } from "@/server/admin/images";
import { getQuestionForEdit } from "@/server/admin/questions";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Question" };

export default function EditorQuestionPage({ params, searchParams }: PageProps<"/redaction/[faculty]/questions/[id]">) {
  return (
    <Suspense fallback={<QuestionEditorSkeleton />}>
      <QuestionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Opened from "Mes questions" (`?from=mine` / `?from=sentBack`) or the reports inbox
 * (`?from=reports`): first in the breadcrumb, and where a save returns.
 */
function backTo(slug: string, id: string, from: string | undefined) {
  if (from === "mine") return { href: editorFacultyPath(slug, "/questions"), label: "Mes questions" };
  if (from === "sentBack") return { href: editorFacultyPath(slug, "/questions?tab=sentBack"), label: "Renvoyées" };
  if (from === "reports") return { href: reportsBackPath(slug, id, "editor"), label: "Signalements" };
  return undefined;
}

/** Own question: the editor. Someone else's: a read-only preview (`canEdit` false). */
async function QuestionContent({ params, searchParams }: { params: Promise<{ faculty: string; id: string }>; searchParams: Promise<Params> }) {
  const [{ faculty: slug, id }, query] = await Promise.all([params, searchParams]);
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
      paths={{ ...questionEditorPaths("editor", faculty.slug, data.exam.id, data.clinicalCase?.id ?? null), back: backTo(faculty.slug, id, first(query.from)) }}
    />
  );
}
