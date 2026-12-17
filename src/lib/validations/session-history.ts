import { z } from "zod";

import { SESSION_NAME_MAX } from "@/lib/sessions/naming";

const id = z.string().trim().min(1).max(40);

export const EMPTY_NAME_MESSAGE = "Le nom ne peut pas être vide";

/** A session of the list, in the faculty of the URL. */
export const sessionIdSchema = z.object({ facultySlug: z.string().trim().min(1).max(40), sessionId: id });

/** Renommer (decision R3: an empty name is refused, no generated name). */
export const renameSessionSchema = sessionIdSchema.extend({
  name: z
    .string()
    .trim()
    .min(1, { error: EMPTY_NAME_MESSAGE })
    .max(SESSION_NAME_MAX, { error: `${SESSION_NAME_MAX} caractères maximum.` }),
  expectedName: z.string().max(SESSION_NAME_MAX * 2),
});

/** Nouvelle tentative: every question (default), or only the wrong / flagged ones (part 3). */
export const restartSessionSchema = sessionIdSchema.extend({
  variant: z.enum(["all", "wrong", "flagged"]).default("all"),
});

export type RenameSessionInput = z.infer<typeof renameSessionSchema>;
