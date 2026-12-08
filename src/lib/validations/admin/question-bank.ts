import { z } from "zod";

import { BULK_LIMIT, REVIEW_NOTE_MAX } from "@/lib/admin/question-bank";

const id = z.string().trim().min(1).max(40);

/** 1–200 distinct question ids (the bar never sends more: page sizes stop at 100). */
const ids = z
  .array(id)
  .min(1, "Choisis au moins une question.")
  .max(BULK_LIMIT, `${BULK_LIMIT} questions au plus par action.`)
  .refine((list) => new Set(list).size === list.length, "Questions en double.");

export const bulkIdsSchema = z.object({ ids });

export const bulkChangeCourseSchema = z.object({ ids, courseId: id });

export const restoreQuestionSchema = z.object({ id });

/** Publier from the review queue: one question, still the version the admin read. */
export const reviewPublishSchema = z.object({ id, expectedUpdatedAt: z.iso.datetime() });

export const sendBackSchema = z.object({
  id,
  expectedUpdatedAt: z.iso.datetime(),
  note: z
    .string()
    .trim()
    .min(1, "Écris un commentaire pour l'auteur.")
    .max(REVIEW_NOTE_MAX, `Le commentaire fait au plus ${REVIEW_NOTE_MAX} caractères.`),
});
