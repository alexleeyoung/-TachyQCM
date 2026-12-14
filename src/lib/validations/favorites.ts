import { z } from "zod";

import { QUESTION_KINDS } from "@/lib/sessions/filters";

const id = z.string().trim().min(1).max(40);

export const favoriteTargetSchema = z.object({ facultySlug: z.string().trim().min(1).max(40), questionId: id });

export const restoreFavoriteSchema = z.object({ questionId: id, createdAt: z.iso.datetime() });

export const favoritesSessionSchema = z.object({
  yearId: id,
  moduleIds: z.array(id).max(100).transform((ids) => [...new Set(ids)]),
  types: z.array(z.enum(QUESTION_KINDS)).max(QUESTION_KINDS.length).transform((t) => [...new Set(t)]),
});
