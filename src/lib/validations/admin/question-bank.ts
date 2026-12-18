import { z } from "zod";

import { BULK_LIMIT } from "@/lib/admin/question-bank";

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
