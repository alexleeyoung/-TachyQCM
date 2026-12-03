import type { ExamPeriod, SourceKind } from "../../src/generated/prisma/enums";

export type YearSlug = "1a" | "2a" | "3a" | "4a" | "5a" | "6a" | "residanat";

/** Faculties that get demo content (Constantine stays empty: "Bientôt"). */
export type SeedFaculty = "alger" | "oran";

export type FiveOptions = [string, string, string, string, string];

/** Letters of the correct options, in the order the options are written ("A" … "E"). */
export type CorrectLetters = string;

interface QuestionExtras {
  imageUrl?: string;
  /** Force the exam (index 0–3 in the module's exam list). Default: spread round-robin. */
  exam?: number;
  /** DRAFT question by subadmin@: never visible to students. */
  draft?: boolean;
  /** Soft-deleted question (deletedAt set). */
  deleted?: boolean;
}

export interface SeedChoiceQuestion extends QuestionExtras {
  type: "QCM" | "QCS";
  course: string;
  statement: string;
  /** Written in any order: the seed shuffles them (seeded) before labelling A–E. */
  options: FiveOptions;
  correct: CorrectLetters;
  explanation: string | null;
}

export interface SeedQrocQuestion extends QuestionExtras {
  type: "QROC";
  course: string;
  statement: string;
  answer: string;
  explanation: string | null;
}

export type SeedQuestion = SeedChoiceQuestion | SeedQrocQuestion;

export interface SeedCaseQuestion {
  type: "QCM" | "QCS";
  statement: string;
  options: FiveOptions;
  correct: CorrectLetters;
  explanation: string;
  imageUrl?: string;
}

export interface SeedClinicalCase {
  /** Course of every question in the case. */
  course: string;
  /** Exam index (0–3) the case belongs to. */
  exam: number;
  statement: string;
  imageUrl?: string;
  questions: SeedCaseQuestion[];
}

export interface SeedModuleContent {
  module: string;
  questions: SeedQuestion[];
  cases: SeedClinicalCase[];
}

export interface SeedExam {
  kind: SourceKind;
  year: number;
  period: ExamPeriod;
  freeSample?: boolean;
}

export interface SeedModule {
  /** Default: Alger. */
  faculty?: SeedFaculty;
  year: YearSlug;
  name: string;
  courses: string[];
  /** Empty for 2A / 4A / 6A (empty-state testing). */
  exams: SeedExam[];
}

// ------------------------------------------------------------
// Helpers to keep the question files short and readable
// ------------------------------------------------------------

export function qcm(
  course: string,
  statement: string,
  options: FiveOptions,
  correct: CorrectLetters,
  explanation: string | null,
  extras: QuestionExtras = {},
): SeedChoiceQuestion {
  return { type: "QCM", course, statement, options, correct, explanation, ...extras };
}

export function qcs(
  course: string,
  statement: string,
  options: FiveOptions,
  correct: CorrectLetters,
  explanation: string | null,
  extras: QuestionExtras = {},
): SeedChoiceQuestion {
  return { type: "QCS", course, statement, options, correct, explanation, ...extras };
}

export function qroc(
  course: string,
  statement: string,
  answer: string,
  explanation: string | null,
  extras: QuestionExtras = {},
): SeedQrocQuestion {
  return { type: "QROC", course, statement, answer, explanation, ...extras };
}

export function caseQ(
  type: "QCM" | "QCS",
  statement: string,
  options: FiveOptions,
  correct: CorrectLetters,
  explanation: string,
  imageUrl?: string,
): SeedCaseQuestion {
  return { type, statement, options, correct, explanation, imageUrl };
}

export const IMAGES = {
  ecg: "/seed/ecg-placeholder.png",
  radioThorax: "/seed/radio-thorax-placeholder.png",
  clinicalCase: "/seed/clinical-case-placeholder.png",
} as const;
