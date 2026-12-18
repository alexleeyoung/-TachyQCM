import type { PageWindow } from "@/lib/admin/table-url";
import type { BankTab } from "@/lib/admin/question-bank";
import type { EditorQuestionType } from "@/lib/admin/question-form";

/** One row of the bank (tabs "Toutes" and "Corbeille"). */
export interface BankRow {
  id: string;
  /** One line, formatting markers removed. */
  excerpt: string;
  type: EditorQuestionType;
  inCase: boolean;
  courseId: string;
  courseName: string;
  moduleId: string;
  moduleName: string;
  examId: string;
  /** "Cardiologie 2024 · P2" */
  examLabel: string;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
  noExplanation: boolean;
  hasImage: boolean;
  openReports: number;
  /** A question of the same module looks like this one (pg_trgm). */
  hasSimilar: boolean;
  /** Trash only. */
  deletedAt: string | null;
  deletedByName: string | null;
}

export interface BankOption {
  value: string;
  label: string;
}

/** What the filters and the "Changer de cours" dialog choose from (this faculty only). */
export interface BankOptions {
  levels: BankOption[];
  /** `group`: the level, to scope modules to the chosen levels. */
  modules: (BankOption & { levelId: string })[];
  courses: (BankOption & { moduleId: string })[];
  exams: (BankOption & { moduleId: string })[];
  authors: BankOption[];
}

export interface BankPage {
  rows: BankRow[];
  total: number;
  window: PageWindow;
}

export type BankCounts = Record<BankTab, number>;

export interface BulkResult {
  /** Rows actually changed (those already on the chosen course are skipped). */
  changed: number;
  skipped: number;
}
