import { z } from "zod";

import { MAX_SESSION_QUESTIONS, QUESTION_KINDS, QUESTION_POOLS, SOURCE_KINDS } from "@/lib/sessions/filters";
import { SESSION_NAME_MAX } from "@/lib/sessions/naming";

export const MAX_SESSION_COURSES = 300;
export const MAX_TIME_LIMIT_MINUTES = 600;
const MIN_EXAM_YEAR = 1990;
const MAX_EXAM_YEAR = 2100;

const id = z.string().trim().min(1).max(40);
const examYear = z.number().int().min(MIN_EXAM_YEAR).max(MAX_EXAM_YEAR).nullable();

/** Filters sent by the builder (live preview and creation). */
export const questionFiltersSchema = z
  .object({
    yearId: id,
    courseIds: z
      .array(id)
      .min(1, { error: "Choisis au moins un cours." })
      .max(MAX_SESSION_COURSES)
      .transform((ids) => [...new Set(ids)]),
    pool: z.enum(QUESTION_POOLS),
    types: z.array(z.enum(QUESTION_KINDS)).max(QUESTION_KINDS.length).transform((t) => [...new Set(t)]),
    yearFrom: examYear,
    yearTo: examYear,
    sourceKinds: z.array(z.enum(SOURCE_KINDS)).max(SOURCE_KINDS.length).transform((s) => [...new Set(s)]),
  })
  .refine((f) => f.yearFrom === null || f.yearTo === null || f.yearFrom <= f.yearTo, {
    error: "L'année de début doit précéder l'année de fin.",
    path: ["yearTo"],
  });

export type QuestionFiltersInput = z.infer<typeof questionFiltersSchema>;

export const createQcmSessionSchema = z
  .object({
    filters: questionFiltersSchema,
    name: z.string().trim().max(SESSION_NAME_MAX, { error: `${SESSION_NAME_MAX} caractères maximum.` }),
    /** null = every matching question, up to MAX_SESSION_QUESTIONS. */
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_SESSION_QUESTIONS, { error: `${MAX_SESSION_QUESTIONS} questions maximum par session.` })
      .nullable(),
    timing: z.enum(["PRACTICE", "EXAM"]),
    timeLimitMinutes: z.number().int().min(1).max(MAX_TIME_LIMIT_MINUTES).nullable(),
    shuffle: z.boolean(),
  })
  .refine((s) => s.timing === "PRACTICE" || s.timeLimitMinutes !== null, {
    error: "Indique la durée de l'examen.",
    path: ["timeLimitMinutes"],
  });

export type CreateQcmSessionInput = z.infer<typeof createQcmSessionSchema>;

export const MAX_SESSION_EXAMS = 6;

/** "Session par examen": exams in the order the student chose them. */
export const createExamSessionSchema = z
  .object({
    yearId: id,
    examIds: z
      .array(id)
      .min(1, { error: "Choisis au moins un examen." })
      .max(MAX_SESSION_EXAMS, { error: `${MAX_SESSION_EXAMS} examens maximum.` })
      .refine((ids) => new Set(ids).size === ids.length, { error: "Un examen est choisi deux fois." }),
    name: z.string().trim().max(SESSION_NAME_MAX, { error: `${SESSION_NAME_MAX} caractères maximum.` }),
    timing: z.enum(["PRACTICE", "EXAM"]),
    timeLimitMinutes: z.number().int().min(1).max(MAX_TIME_LIMIT_MINUTES).nullable(),
  })
  .refine((s) => s.timing === "PRACTICE" || s.timeLimitMinutes !== null, {
    error: "Indique la durée de l'examen.",
    path: ["timeLimitMinutes"],
  });

export type CreateExamSessionInput = z.infer<typeof createExamSessionSchema>;

/** "Refaire mes erreurs" of one exam (Practice mode, no options). */
export const examMistakesSchema = z.object({ yearId: id, examId: id });

export type ExamMistakesInput = z.infer<typeof examMistakesSchema>;
