// Links of the question tools, shared by the admin panel (`/admin/<slug>/…`) and the sub
// admin workspace (`/redaction/<slug>/…`). A component never builds an admin link itself:
// a sub admin sent to `/admin/…` is bounced to `/redaction` and loses their place.

import { adminFacultyPath, editorFacultyPath } from "@/lib/faculty/paths";

export type WorkArea = "admin" | "editor";

/** `workFacultyPath("editor", "oran", "/exams")` → `/redaction/oran/exams`. */
export function workFacultyPath(area: WorkArea, slug: string, path: string = "/"): string {
  return area === "admin" ? adminFacultyPath(slug, path) : editorFacultyPath(slug, path);
}

/** Links of an exam page's outline (`OutlinePaths`). */
export function examOutlinePaths(area: WorkArea, slug: string, examId: string) {
  const path = (p: string) => workFacultyPath(area, slug, p);
  return {
    newQuestion: path(`/exams/${examId}/questions/new`),
    questionBase: path("/questions/"),
    newCase: path(`/exams/${examId}/cases/new`),
    caseBase: path("/cases/"),
  };
}

/** Workspace exam page links (`/redaction/<slug>/exams/<id>/…`). */
export function editorExamPaths(slug: string, examId: string) {
  return examOutlinePaths("editor", slug, examId);
}

/** Links of the question editor (`EditorPaths`, without `back`): inside a case, "suivante" stays in it. */
export function questionEditorPaths(area: WorkArea, slug: string, examId: string, caseId: string | null) {
  const path = (p: string) => workFacultyPath(area, slug, p);
  return {
    exam: path(`/exams/${examId}`),
    newQuestion: caseId ? path(`/cases/${caseId}/questions/new`) : path(`/exams/${examId}/questions/new`),
    questionBase: path("/questions/"),
    clinicalCase: caseId ? path(`/cases/${caseId}`) : undefined,
  };
}

/** The workspace exam picker's views: "À saisir" (assigned to the viewer, T1), table, coverage. */
export const EDITOR_EXAMS_VIEWS = ["assigned", "table", "coverage"] as const;
export type EditorExamsView = (typeof EDITOR_EXAMS_VIEWS)[number];

/** Table params: a link carrying one (`?mine=1` from the home) opens the table. */
export const TABLE_KEYS = ["mine", "q", "studyYear", "module", "kind", "examYear", "period", "content", "assignment", "sort", "page"];

/** `?view=` when valid, else "À saisir" when the viewer has exams to type (and no table filter is set), else the table. */
export function editorExamsView(params: Record<string, string | string[] | undefined>, hasAssigned: boolean): { view: EditorExamsView; defaultView: EditorExamsView } {
  const defaultView: EditorExamsView = hasAssigned ? "assigned" : "table";
  const raw = typeof params.view === "string" ? params.view : undefined;
  if ((EDITOR_EXAMS_VIEWS as readonly string[]).includes(raw ?? "")) return { view: raw as EditorExamsView, defaultView };
  return { view: TABLE_KEYS.some((k) => params[k] !== undefined) ? "table" : defaultView, defaultView };
}

/** Links of the case editor (`CasePaths`). */
export function caseEditorPaths(area: WorkArea, slug: string, examId: string) {
  const path = (p: string) => workFacultyPath(area, slug, p);
  return { exam: path(`/exams/${examId}`), caseBase: path("/cases/"), questionBase: path("/questions/") };
}
