import type { QuestionKind } from "@/lib/question-types";
import type { QuestionGroup } from "@/lib/sessions/filters";

export interface BuilderCourse {
  id: string;
  name: string;
  /** Published questions of the course (no filter). */
  questionsCount: number;
  /** "Souvent tombé": appears in many distinct exams. */
  hot: boolean;
  /** Student's success rate, null under MASTERY_MIN_ANSWERS answers. */
  mastery: { rate: number; answered: number } | null;
}

export interface BuilderModule {
  id: string;
  name: string;
  questionsCount: number;
  courses: BuilderCourse[];
}

export interface BuilderData {
  year: { id: string; slug: string; name: string };
  modules: BuilderModule[];
  groups: QuestionGroup[];
}

/** Module of the "Session par examen" catalog, in the year's order. */
export interface CatalogModule {
  id: string;
  name: string;
  /** Position in the year (module color). */
  index: number;
  /** In the module's order ("Contenu" of an exam card). */
  courses: { id: string; name: string }[];
}

export interface PreviewResult {
  total: number;
  byType: Partial<Record<QuestionKind, number>>;
}

export type ActionResult<T> = { success: true; data: T } | { success: false; error: string };
