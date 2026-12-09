import type { OutlineQuestion } from "@/types/admin-exams";
import type { EditorExam } from "@/types/admin-questions";

/** The clinical case a question belongs to, as the question editor shows it. */
export interface EditorCase {
  id: string;
  /** "Cas clinique 2": its number in exam order. */
  number: number;
  statement: string;
  imageUrl: string | null;
  imageAlt: string | null;
  /** Live questions of the case (the one being edited included). */
  questionsCount: number;
  /** Exam number a question added at the end of the case gets. */
  nextNumber: number;
  /** Some questions published, some drafts: students get the case without its drafts. */
  mixed: boolean;
}

/** A question of the case page, with its number in exam order. */
export interface CaseQuestionRow extends OutlineQuestion {
  number: number;
}

export interface CaseEditorData {
  exam: EditorExam;
  /** null: a new case. */
  clinicalCase: {
    id: string;
    number: number;
    statement: string;
    imageUrl: string | null;
    imageAlt: string | null;
    questions: CaseQuestionRow[];
    published: number;
    drafts: number;
    /** Full name, else email (null: author unknown or deleted). */
    createdByName: string | null;
  } | null;
  /** Number a new case gets (it goes at the end of the exam). */
  nextNumber: number;
  /** May create / edit this case and add questions to it (sub admins: their own cases only). */
  canEdit: boolean;
}

export type SaveCaseResult = { ok: true; id: string; touchedPublished: boolean } | { ok: false; reason: "stale" };
