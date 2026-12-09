import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { EditorExamsBrowser } from "@/components/work/EditorExamsBrowser";
import { EXAM_TABLE } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { SOURCE_KINDS } from "@/lib/sessions/filters";
import { first, oneOf, type Params } from "@/lib/sessions/url";
import { editorExamsView } from "@/lib/work/paths";
import { getExamCoverage, getExamFormOptions, listAssignedExams, listExamsAdmin } from "@/server/admin/exams";
import { requireFacultyAccess } from "@/server/auth";

export const metadata: Metadata = { title: "Examens" };

/** Outside the component: the request time is read once, not during render. */
function requestTime(): number {
  return Date.now();
}

export default function EditorExamsPage({ params, searchParams }: PageProps<"/redaction/[faculty]/exams">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les examens" rows={8} />}>
      <ExamsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * The faculty's exams, read-only (an admin creates them): a sub admin picks the one they
 * type into. "Mes qst" = their live questions in it; "Mes examens" = only those.
 */
async function ExamsFrame({ params, searchParams }: { params: Promise<{ faculty: string }>; searchParams: Promise<Params> }) {
  const { user, faculty } = await requireFacultyAccess("editor.access", (await params).faculty);
  const query = await searchParams;
  const author = { authorId: user.id, mineOnly: first(query.mine) === "1" };
  const [summary, options, assigned] = await Promise.all([
    listExamsAdmin(faculty.id, tableStateFromParams({}, EXAM_TABLE), { ...author, mineOnly: false }),
    getExamFormOptions(faculty.id),
    listAssignedExams(faculty.id, user.id),
  ]);
  const assignedOpen = assigned.filter((e) => !e.assignee?.doneAt).length;
  const { view, defaultView } = editorExamsView(query, assignedOpen > 0);
  const now = requestTime();
  const common = { faculty: faculty.slug, viewerId: user.id, options, now, defaultView, assignedOpen };

  let content: ReactNode;
  if (view === "assigned") {
    content = <EditorExamsBrowser {...common} view="assigned" assigned={assigned} />;
  } else if (view === "coverage") {
    const coverage = await getExamCoverage(options, first(query.module), oneOf(SOURCE_KINDS, [first(query.kind) ?? ""])[0], new Date(now));
    content = <EditorExamsBrowser {...common} view="coverage" coverage={coverage} />;
  } else {
    const state = tableStateFromParams(query, EXAM_TABLE);
    const page = await listExamsAdmin(faculty.id, state, author);
    content = <EditorExamsBrowser {...common} view="table" page={page} size={state.size} />;
  }

  return (
    <AdminPage
      breadcrumb={[{ label: faculty.name, href: editorFacultyPath(faculty.slug) }, { label: "Examens" }]}
      title={`Examens · ${faculty.name}`}
      summary={`${plural(summary.totalAll, "examen")} · tu as saisi ${plural(summary.mineQuestions ?? 0, "question")}${
        assignedOpen > 0 ? ` · ${plural(assignedOpen, "examen")} à saisir` : ""
      }`}
    >
      {content}
    </AdminPage>
  );
}
