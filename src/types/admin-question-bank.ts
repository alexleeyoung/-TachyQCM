import type { PageWindow } from "@/lib/admin/table-url";
import type { BankTab, EditorBankTab } from "@/lib/admin/question-bank";
import type { EditorQuestionType, QuestionFormValues } from "@/lib/admin/question-form";
import type { CaseInfo } from "@/lib/sessions/map";

/** One row of the bank (tabs "Toutes" and "Corbeille"). */
export interface BankRow {
  id: string;
  /** One line, formatting markers removed. */
  excerpt: string;
  type: EditorQuestionType;
  inCase: boolean;
  status: "DRAFT" | "PUBLISHED";
  reviewNote: string | null;
  /** Who reviewed it last (sent back or published) and when (ISO). */
  reviewedByName: string | null;
  reviewedAt: string | null;
  /** A draft waiting in the review queue ("Prête à relire", or written by an admin). */
  ready: boolean;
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

/** Tab counts of "Mes questions" (one author). */
export type EditorBankCounts = Record<EditorBankTab, number>;

/** A question of the review queue, with everything the student preview needs (correction included). */
export interface ReviewItem {
  id: string;
  values: QuestionFormValues;
  /** ISO: the version shown (publish / send back are refused when it changed). */
  updatedAt: string;
  createdAt: string;
  authorName: string | null;
  /** Number in exam order and the exam's size. */
  number: number;
  total: number;
  courseName: string;
  /** "Cardiologie 2024 · P2" (list) and "Cardiologie 2024 · P2 · Externat" (preview). */
  examAdminLabel: string;
  examStudentLabel: string;
  examId: string;
  clinicalCase: { id: string; statement: string; imageUrl: string | null; imageAlt: string | null; info: CaseInfo } | null;
}

export interface ReviewQueue {
  /** Every question waiting, beyond the ones loaded. */
  total: number;
  /** Reviewed (published or sent back) by this admin today in this faculty. */
  reviewedToday: number;
  items: ReviewItem[];
}

export interface BulkResult {
  /** Rows actually changed (already published ones are skipped by "Publier", etc.). */
  changed: number;
  skipped: number;
  /** A published question was involved: students' caches must move. */
  touchedPublished: boolean;
}
