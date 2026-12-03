import { z } from "zod";

import { SOURCE_KINDS } from "@/lib/sessions/filters";

const id = z.string().trim().min(1).max(40);
const name = z
  .string()
  .trim()
  .min(2, "Au moins 2 caractères.")
  .max(60, "60 caractères maximum.")
  .transform((s) => s.replace(/\s+/g, " "));
const sortOrder = z.coerce.number().int("Nombre entier.").min(0, "0 ou plus.").max(9999, "9999 maximum.");

export const moveSchema = z.object({ id, direction: z.enum(["up", "down"]) });

// ------------------------------------------------------------
// Study years (no create / delete: the 7 years are fixed)
// ------------------------------------------------------------

export const studyYearFieldsSchema = z.object({
  name,
  priceDzd: z.coerce
    .number({ error: "Prix invalide." })
    .int("Prix en dinars entiers.")
    .min(0, "Le prix ne peut pas être négatif.")
    .max(1_000_000, "1 000 000 DA maximum."),
  isActive: z.boolean(),
});
export type StudyYearFields = z.infer<typeof studyYearFieldsSchema>;

/** `expected`: the values the form loaded, refused if someone changed them meanwhile. */
export const updateStudyYearSchema = z.object({
  id,
  values: studyYearFieldsSchema,
  expected: studyYearFieldsSchema,
});

export const setStudyYearActiveSchema = z.object({ id, isActive: z.boolean() });

// ------------------------------------------------------------
// Sources
// ------------------------------------------------------------

export const sourceFieldsSchema = z.object({
  name,
  kind: z.enum(SOURCE_KINDS, { error: "Choisis un type." }),
  sortOrder,
});
export type SourceFields = z.infer<typeof sourceFieldsSchema>;

export const createSourceSchema = sourceFieldsSchema;
export const updateSourceSchema = z.object({ id, values: sourceFieldsSchema, expected: sourceFieldsSchema });
export const deleteSourceSchema = z.object({ id });
