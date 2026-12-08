import { z } from "zod";

import { BATCH_LABEL_MAX, LABEL_FORBIDDEN, MAX_BATCH_SIZE, algiersDay, deadlineFromDay, maxDeadlineDay } from "@/lib/admin/codes";

const id = z.string().trim().min(1).max(40);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A batch label as typed: trimmed, spaces collapsed, no character that breaks its URL. */
export const batchLabelSchema = z
  .string({ error: "Donne un nom au lot." })
  .transform((v) => v.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(3, { error: "3 caractères au moins." })
      .max(BATCH_LABEL_MAX, { error: `${BATCH_LABEL_MAX} caractères au plus.` })
      .refine((v) => !LABEL_FORBIDDEN.test(v), { error: "Sans / \\ % ? ni #." }),
  );

/** The last day a code can be redeemed ("2027-06-30"), in the future and within 3 years. */
const deadlineDay = z
  .string({ error: "Choisis une date." })
  .refine((v) => DAY.test(v) && !Number.isNaN(deadlineFromDay(v).getTime()), { error: "Choisis une date." })
  .refine((v) => v >= algiersDay(new Date()), { error: "La date doit être aujourd'hui ou plus tard." })
  .refine((v) => v <= maxDeadlineDay(new Date()), { error: "3 ans au plus." });

export const generateCodesSchema = z.object({
  facultyYearId: id,
  count: z
    .number({ error: "Combien de codes ?" })
    .int({ error: "Un nombre entier." })
    .min(1, { error: "1 code au moins." })
    .max(MAX_BATCH_SIZE, { error: `${MAX_BATCH_SIZE} codes au plus par lot.` }),
  label: batchLabelSchema,
  deadlineDay,
});

/** A batch of the URL's faculty; `null` = the old codes without a label. */
const batchLabel = z.string().max(200).nullable();

export const batchSchema = z.object({ label: batchLabel });

export const extendBatchSchema = z.object({ label: batchLabel, deadlineDay });

export const findCodeSchema = z.object({ code: z.string().trim().min(1, { error: "Tape un code." }).max(40) });
