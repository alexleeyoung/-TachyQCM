import type { QuestionFormValues } from "@/lib/admin/question-form";
import type { EditorCase } from "@/types/admin-cases";
import type { StaffCommentsSummary } from "@/types/comments";

/** The exam a question is typed into. */
export interface EditorExam {
  id: string;
  moduleId: string;
  moduleName: string;
  studyYearName: string;
  /** "Cardiologie 2024 · P2" (admin breadcrumb). */
  adminLabel: string;
  /** "Cardiologie 2024 · P2 · Externat" (student preview header, no city). */
  studentLabel: string;
  /** Non-deleted questions of the exam. */
  questionsCount: number;
}

/** A course of the exam's module, most used first. */
export interface EditorCourse {
  id: string;
  name: string;
  /** Non-deleted questions of the module on this course. */
  questionsCount: number;
}

export interface EditorQuestion {
  id: string;
  values: QuestionFormValues;
  /** Number in exam order (1 = first question students get). */
  number: number;
  /** Set when the question belongs to a clinical case. */
  caseNumber: number | null;
  /** Its place inside its case (1 = first), null when standalone. */
  numberInCase: number | null;
  /** ISO: the version the form loaded (optimistic lock). */
  updatedAt: string;
  createdByName: string | null;
  /** Answers already given by students (a correction change asks first). */
  answersCount: number;
  /** Study sessions that contain it (delete confirmation). */
  sessionsCount: number;
  /** Next question in exam order (inside its case for a case question), for "Enregistrer et suivante". */
  nextQuestionId: string | null;
  /** Comments part 5: the "Commentaires (n)" panel. */
  comments: StaffCommentsSummary;
}

export interface QuestionEditorData {
  exam: EditorExam;
  courses: EditorCourse[];
  /** null: a new question. */
  question: EditorQuestion | null;
  /** The clinical case the question is (or will be) in; null for a standalone question. */
  clinicalCase: EditorCase | null;
  /** May save (sub admins: their own questions only). */
  canEdit: boolean;
  /** "+ Nouveau cours" (course.create). */
  canCreateCourse: boolean;
}

export interface SimilarQuestion {
  id: string;
  excerpt: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  examLabel: string;
  /** 0–1 (pg_trgm similarity). */
  score: number;
}

export type SaveQuestionResult =
  | {
      ok: true;
      id: string;
      updatedAt: string;
    }
  /** Someone saved the question after the form loaded it: "Recharger". */
  | { ok: false; reason: "stale" }
  /** The correction of an answered question changes: the admin confirms (no regrade). */
  | { ok: false; reason: "confirm-correction"; answers: number };
