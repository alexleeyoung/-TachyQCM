import { z } from "zod";

import { MIN_EXAM_YEAR } from "@/lib/admin/exams";
import { PERIOD_ORDER, type ExamPeriod } from "@/lib/sessions/exams";
import { SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";

const id = z.string().trim().min(1).max(40);

const examYear = z.coerce
  .number({ error: "Année invalide." })
  .int("Année invalide.")
  .min(MIN_EXAM_YEAR, `${MIN_EXAM_YEAR} au plus tôt.`)
  // Checked at parse time: next year's exams can be typed in December
  .refine((y) => y <= new Date().getFullYear() + 1, { error: "Année trop lointaine." });

/** What identifies an exam: one per module, kind, year and period. */
export const examKeySchema = z.object({
  moduleId: z.string().trim().min(1, "Choisis un module.").max(40),
  kind: z.enum(SOURCE_KINDS as [SourceKind, ...SourceKind[]], { error: "Choisis un type d'examen." }),
  examYear,
  period: z.enum(PERIOD_ORDER as [ExamPeriod, ...ExamPeriod[]], { error: "Choisis une période." }),
});
export type ExamKey = z.infer<typeof examKeySchema>;

export const examFieldsSchema = examKeySchema.extend({ isFreeSample: z.boolean() });
export type ExamFields = z.infer<typeof examFieldsSchema>;

export const createExamSchema = examFieldsSchema;

/** `expected`: the values the form loaded, refused if someone changed them meanwhile. */
export const updateExamSchema = z.object({ id, values: examFieldsSchema, expected: examFieldsSchema });

export const deleteExamSchema = z.object({ id });

/** Live duplicate check of the form (`exceptId`: the exam being edited). */
export const findExamSchema = examKeySchema.extend({ exceptId: id.optional() });

/** `expectedCount`: the number of drafts the confirmation showed. */
export const publishExamDraftsSchema = z.object({ id, expectedCount: z.number().int().min(1).max(10_000) });
