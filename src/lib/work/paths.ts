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

/** Links of the case editor (`CasePaths`). */
export function caseEditorPaths(area: WorkArea, slug: string, examId: string) {
  const path = (p: string) => workFacultyPath(area, slug, p);
  return { exam: path(`/exams/${examId}`), caseBase: path("/cases/"), questionBase: path("/questions/") };
}
