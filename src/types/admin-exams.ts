import type { PageWindow } from "@/lib/admin/table-url";
import type { ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";
import type { ExamAssignee } from "@/types/admin-team";

export type QuestionType = "QCM" | "QCS" | "QROC";

/** One exam of the admin list, with its content counts. */
export interface AdminExamRow {
  id: string;
  moduleId: string;
  moduleName: string;
  facultyYearId: string;
  studyYearName: string;
  studyYearSlug: string;
  studyYearOrder: number;
  kind: SourceKind;
  examYear: number;
  period: ExamPeriod;
  isFreeSample: boolean;
  /** ISO date. */
  createdAt: string;
  /** Published, not deleted. */
  published: number;
  /** Drafts, not deleted. */
  drafts: number;
  /** Soft-deleted questions (they still block a delete and a module change). */
  deleted: number;
  cases: number;
  /** Workspace only: the viewer's own live questions in this exam ("Mes qst"). */
  mine?: number;
  /** The sub admin typing it (T1); null / missing when nobody. */
  assignee?: ExamAssignee | null;
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface AdminExamPage {
  rows: AdminExamRow[];
  total: number;
  window: PageWindow;
  /** Every exam, whatever the filters. */
  totalAll: number;
  /** Published questions of every exam. */
  publishedAll: number;
  /** Workspace: exams of the faculty holding the viewer's questions ("Mes examens"). */
  mineAll?: number;
  /** Workspace: the viewer's live questions in the faculty ("tu as saisi 63 questions"). */
  mineQuestions?: number;
  /** Filter options, each counted under the other filters and the search. */
  options: {
    studyYear: FacetOption[];
    module: FacetOption[];
    kind: FacetOption[];
    examYear: FacetOption[];
    period: FacetOption[];
    content: FacetOption[];
    assignment: FacetOption[];
  };
}

/** What the create / edit form chooses from (one faculty's years; `id` = FacultyYear id). */
export interface ExamFormOptions {
  years: { id: string; name: string; slug: string }[];
  modules: { id: string; name: string; facultyYearId: string }[];
}

export interface CoverageCell {
  period: ExamPeriod;
  exam: { id: string; published: number; drafts: number; assignee?: ExamAssignee | null } | null;
}

export interface CoverageGrid {
  periods: ExamPeriod[];
  rows: { year: number; cells: CoverageCell[] }[];
}

export interface ExamCoverage {
  module: { id: string; name: string; facultyYearId: string; studyYearName: string };
  /** Every exam kind with its number of exams in this module. */
  kinds: { kind: SourceKind; examsCount: number }[];
  kind: SourceKind;
  grid: CoverageGrid;
}

// ------------------------------------------------------------
// Exam page
// ------------------------------------------------------------

export type OutlineStatus = "PUBLISHED" | "DRAFT";

export interface OutlineQuestion {
  id: string;
  position: number;
  type: QuestionType;
  /** First characters of the statement. */
  excerpt: string;
  courseName: string;
  status: OutlineStatus;
  noExplanation: boolean;
  openReports: number;
  /** Who typed it (ownership: sub admins edit and move their own items only). */
  createdById: string | null;
  /** "Amine B." (null: unknown or deleted account). */
  authorName: string | null;
}

export type OutlineItem =
  | { kind: "question"; question: OutlineQuestion }
  | {
      kind: "case";
      id: string;
      number: number;
      position: number;
      excerpt: string;
      hasImage: boolean;
      questions: OutlineQuestion[];
      createdById: string | null;
      authorName: string | null;
    };

export interface ExamCourseCoverage {
  id: string;
  name: string;
  /** Non-deleted questions of this exam on this course. */
  count: number;
}

export interface ExamOutline {
  exam: AdminExamRow;
  items: OutlineItem[];
  courses: ExamCourseCoverage[];
  /** Sessions that contain this exam (they block a delete). */
  sessionsCount: number;
}

// ------------------------------------------------------------
// Student preview (no answers)
// ------------------------------------------------------------

export interface PreviewQuestion {
  id: string;
  number: number;
  type: QuestionType;
  statement: string;
  imageUrl: string | null;
  imageAlt: string | null;
  courseName: string;
  status: OutlineStatus;
  options: { label: string; text: string }[];
}

export type PreviewItem =
  | { kind: "question"; question: PreviewQuestion }
  | { kind: "case"; id: string; number: number; statement: string; imageUrl: string | null; imageAlt: string | null; questions: PreviewQuestion[] };

export interface ExamPreview {
  exam: AdminExamRow;
  items: PreviewItem[];
}
