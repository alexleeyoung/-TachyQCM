import type { EditorStatus, QuestionFormValues } from "@/lib/admin/question-form";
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
  /** Non-deleted questions of the exam (drafts included). */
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
  status: EditorStatus;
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
  /** A draft an admin sent back with a comment (cleared when its author saves it). */
  sentBack: { note: string; byName: string | null; at: string | null } | null;
  /** A draft waiting in the admin review queue ("En relecture"). */
  ready: boolean;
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
  /** May set Brouillon / Publié. */
  canPublish: boolean;
  /** May save (sub admins: their own questions only). */
  canEdit: boolean;
  /** "+ Nouveau cours" (structure.manage). */
  canCreateCourse: boolean;
}

export interface SimilarQuestion {
  id: string;
  excerpt: string;
  /** "Cardiologie 2024 · P2 · Externat" */
  examLabel: string;
  status: EditorStatus;
  /** 0–1 (pg_trgm similarity). */
  score: number;
}

export type SaveQuestionResult =
  | {
      ok: true;
      id: string;
      updatedAt: string;
      published: boolean;
      wasPublished: boolean;
      /** A draft now in the review queue. */
      ready: boolean;
      /** It was sent back: this save answered the admin's comment. */
      wasSentBack?: boolean;
    }
  /** Someone saved the question after the form loaded it: "Recharger". */
  | { ok: false; reason: "stale" }
  /** The correction of an answered question changes: the admin confirms (no regrade). */
  | { ok: false; reason: "confirm-correction"; answers: number };
