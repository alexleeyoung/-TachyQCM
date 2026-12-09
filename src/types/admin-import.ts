import type { CheckedRow, ImportSummary } from "@/lib/admin/import/validate";

export type { CheckedRow, ImportSummary };

/** An exam the import can go into ("Cardiologie 2024 · P2 · Externat"). */
export interface ImportExamOption {
  id: string;
  label: string;
  studyYearName: string;
  moduleId: string;
  moduleName: string;
  /** Live questions (published + drafts): the import appends after them. */
  questionsCount: number;
}

export interface HeaderMessage {
  level: "error" | "warning";
  message: string;
}

/** Every row as it will be saved, with its errors and warnings. */
export interface ImportPreview {
  examId: string;
  moduleId: string;
  moduleName: string;
  /** The module's courses (suggestions while fixing a row). */
  courseNames: string[];
  rows: CheckedRow[];
  summary: ImportSummary;
}

export interface ImportFilePreview extends ImportPreview {
  fileName: string;
  headerMessages: HeaderMessage[];
}

export type PreviewFileResult = { ok: true; preview: ImportFilePreview } | { ok: false; error: string };

export interface CommitImportResult {
  importId: string;
  examId: string;
  questions: number;
  cases: number;
  published: boolean;
  /** Sub admin drafts sent to the review queue. */
  sentToReview: boolean;
}

export interface UndoImportResult {
  questions: number;
  wasPublished: boolean;
}

export interface ImportHistoryRow {
  id: string;
  /** ISO dates. */
  createdAt: string;
  undoneAt: string | null;
  examId: string;
  examLabel: string;
  fileName: string;
  questions: number;
  cases: number;
  skipped: number;
  published: boolean;
  authorName: string | null;
  /** Still within the 24 h and not undone. */
  canUndo: boolean;
}
