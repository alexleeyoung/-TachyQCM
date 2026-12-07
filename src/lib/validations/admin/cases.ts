import { z } from "zod";

import { imageFields, imageInputSchema } from "@/lib/validations/admin/question";

const id = z.string().trim().min(1).max(40);

export const CASE_STATEMENT_MIN = 10;
export const CASE_STATEMENT_MAX = 8000;

/** The case form, shared by the page (client) and the actions (server). */
export const caseFieldsSchema = z
  .object({
    statement: z
      .string()
      .trim()
      .min(CASE_STATEMENT_MIN, `L'énoncé du cas fait au moins ${CASE_STATEMENT_MIN} caractères.`)
      .max(CASE_STATEMENT_MAX, `L'énoncé du cas fait au plus ${CASE_STATEMENT_MAX} caractères.`),
    ...imageInputSchema,
  })
  .transform((v) => ({ statement: v.statement, ...imageFields(v) }));

export type CaseFormValues = z.input<typeof caseFieldsSchema>;
export type CaseSave = z.output<typeof caseFieldsSchema>;

export const createCaseSchema = z.object({ examId: id, values: caseFieldsSchema });

/** `expected`: the case as the form loaded it (refused when someone changed it meanwhile). */
export const updateCaseSchema = z.object({
  id,
  values: caseFieldsSchema,
  expected: z.object({ statement: z.string().max(CASE_STATEMENT_MAX), imageUrl: z.string().max(1000).nullable(), imageAlt: z.string().max(400).nullable() }),
});

export const deleteCaseSchema = z.object({ id });

// ------------------------------------------------------------
// Ordering
// ------------------------------------------------------------

/** 1-based target place; ↑ / ↓ send the place before / after. */
const to = z.number().int().min(1).max(10_000);

export const moveBlockSchema = z.object({ examId: id, block: z.object({ kind: z.enum(["question", "case"]), id }), to });
export const moveInCaseSchema = z.object({ caseId: id, questionId: id, to });
/** `caseId` null: "Sortir du cas". */
export const moveToCaseSchema = z.object({ questionId: id, caseId: id.nullable() });

/** First message per field of the case form. */
export function caseFormErrors(values: CaseFormValues): Partial<Record<"statement" | "imageAlt", string>> {
  const parsed = caseFieldsSchema.safeParse(values);
  if (parsed.success) return {};
  const out: Partial<Record<"statement" | "imageAlt", string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "statement" || field === "imageAlt") out[field] ??= issue.message;
  }
  return out;
}
