import { z } from "zod";

import { MAX_ASSIGN, REQUEST_NOTE_MAX } from "@/lib/admin/team";
import { examKeySchema } from "@/lib/validations/admin/exams";

const id = z.string().trim().min(1).max(40);

/** Optional note: empty → null. */
const note = z
  .string()
  .trim()
  .max(REQUEST_NOTE_MAX, `${REQUEST_NOTE_MAX} caractères au plus.`)
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

// Assignments (T1) ---------------------------------------------------------

export const assignExamsSchema = z.object({
  userId: id,
  examIds: z.array(id).min(1, "Choisis au moins un examen.").max(MAX_ASSIGN, `${MAX_ASSIGN} examens au plus à la fois.`),
});

export const examIdSchema = z.object({ examId: id });

export const assignmentDoneSchema = z.object({ examId: id, done: z.boolean() });

// Requests (T3) ------------------------------------------------------------

export const contentRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("EXAM"),
    moduleId: examKeySchema.shape.moduleId,
    examKind: examKeySchema.shape.kind,
    examYear: examKeySchema.shape.examYear,
    period: examKeySchema.shape.period,
    note,
  }),
  z.object({
    kind: z.literal("COURSE"),
    moduleId: examKeySchema.shape.moduleId,
    courseName: z.string().trim().min(2, "Au moins 2 caractères.").max(120, "120 caractères au plus."),
    note,
  }),
]);

export type ContentRequestInput = z.output<typeof contentRequestSchema>;

export const completeRequestSchema = z.object({ id, resultId: id.nullish().transform((v) => v ?? null) });

export const rejectRequestSchema = z.object({ id, note });

export const createRequestedCourseSchema = z.object({
  id,
  name: z.string().trim().min(2, "Au moins 2 caractères.").max(120, "120 caractères au plus."),
});
