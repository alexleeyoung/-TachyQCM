import { z } from "zod";

import { REJECT_NOTE_MAX } from "@/lib/admin/reports";

const id = z.string().trim().min(1).max(40);

export const reportGroupSchema = z.object({ questionId: id });

/** The open reports the admin saw (one arriving meanwhile stays open). */
const reportIds = z
  .array(id)
  .min(1, "Aucun signalement à traiter.")
  .max(500)
  .refine((list) => new Set(list).size === list.length, "Signalements en double.");

export const fixReportsSchema = z.object({ questionId: id, reportIds });

export const rejectReportsSchema = z.object({
  questionId: id,
  reportIds,
  note: z.string().trim().max(REJECT_NOTE_MAX, `La note fait au plus ${REJECT_NOTE_MAX} caractères.`).optional().default(""),
});

export const checkCorrectionSchema = z.object({
  questionId: id,
  suspect: z.object({ label: z.string().regex(/^[A-E]$/), share: z.number().int().min(0).max(100), total: z.number().int().min(0) }).nullable(),
});
