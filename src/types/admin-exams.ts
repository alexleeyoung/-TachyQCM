import type { PageWindow } from "@/lib/admin/table-url";
import type { ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";

export type QuestionType = "QCM" | "QCS" | "QROC";

/** One exam of the admin list, with its content counts. */
export interface AdminExamRow {
  id: string;
  moduleId: string;
  moduleName: string;
  studyYearId: string;
  studyYearName: string;
  studyYearSlug: string;
  studyYearOrder: number;
  sourceId: string;
  sourceName: string;
  sourceKind: SourceKind;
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
  /** Filter options, each counted under the other filters and the search. */
  options: {
    studyYear: FacetOption[];
    module: FacetOption[];
    source: FacetOption[];
    examYear: FacetOption[];
    period: FacetOption[];
    content: FacetOption[];
  };
}

/** What the create / edit form chooses from. */
export interface ExamFormOptions {
  years: { id: string; name: string; slug: string }[];
  modules: { id: string; name: string; studyYearId: string }[];
  sources: { id: string; name: string; kind: SourceKind }[];
}

export interface CoverageCell {
  period: ExamPeriod;
  exam: { id: string; published: number; drafts: number } | null;
}

export interface CoverageGrid {
  periods: ExamPeriod[];
  rows: { year: number; cells: CoverageCell[] }[];
}

export interface ExamCoverage {
  module: { id: string; name: string; studyYearId: string; studyYearName: string };
  /** Sources that have exams in this module first, then the others. */
  sources: { id: string; name: string; examsCount: number }[];
  sourceId: string | null;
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
}

export type OutlineItem =
  | { kind: "question"; question: OutlineQuestion }
  | { kind: "case"; id: string; number: number; position: number; excerpt: string; questions: OutlineQuestion[] };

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
  courseName: string;
  status: OutlineStatus;
  options: { label: string; text: string }[];
}

export type PreviewItem =
  | { kind: "question"; question: PreviewQuestion }
  | { kind: "case"; id: string; number: number; statement: string; imageUrl: string | null; questions: PreviewQuestion[] };

export interface ExamPreview {
  exam: AdminExamRow;
  items: PreviewItem[];
}
