import { z } from "zod";

export const NOTE_MAX = 2000;
export const QROC_MAX = 2000;
export const REPORT_MESSAGE_MAX = 1000;
const MAX_POSITION = 5000;

const id = z.string().trim().min(1).max(40);
const label = z.enum(["A", "B", "C", "D", "E"]);
const labels = z.array(label).max(5).transform((l) => [...new Set(l)]);
const confidence = z.enum(["SURE", "UNSURE", "GUESS"]).nullable();
const target = { sessionId: id, questionId: id };

export const choiceAnswerSchema = z.object({
  ...target,
  selected: labels,
  eliminated: labels,
  confidence,
  timeSpentSec: z.number().min(0).max(86_400),
});

export const qrocSchema = z.object({
  ...target,
  text: z.string().trim().min(1, { error: "Écris ta réponse." }).max(QROC_MAX, { error: `${QROC_MAX} caractères maximum.` }),
  timeSpentSec: z.number().min(0).max(86_400),
});

/** "Voir les réponses" of a clinical case: every question still to correct, answered or not. */
export const caseAnswersSchema = z.object({
  sessionId: id,
  caseId: id,
  answers: z
    .array(
      z.object({
        questionId: id,
        selected: labels,
        eliminated: labels,
        confidence,
        text: z.string().trim().max(QROC_MAX, { error: `${QROC_MAX} caractères maximum.` }),
        timeSpentSec: z.number().min(0).max(86_400),
      }),
    )
    .min(1)
    .max(20)
    .refine((a) => new Set(a.map((x) => x.questionId)).size === a.length, { error: "Questions en double." }),
});

export const selfAssessSchema = z.object({ ...target, correct: z.boolean() });
export const draftSchema = z.object({ ...target, eliminated: labels, confidence });
export const flagSchema = z.object({ ...target, flagged: z.boolean() });
export const favoriteSchema = z.object({ ...target, favorite: z.boolean() });
export const noteSchema = z.object({
  ...target,
  note: z.string().trim().max(NOTE_MAX, { error: `${NOTE_MAX} caractères maximum.` }),
});
export const reportSchema = z.object({
  ...target,
  reason: z.enum(["WRONG_ANSWER", "TYPO", "OUTDATED", "IMAGE_MISSING", "OTHER"]),
  message: z.string().trim().max(REPORT_MESSAGE_MAX, { error: `${REPORT_MESSAGE_MAX} caractères maximum.` }),
});
export const positionSchema = z.object({ sessionId: id, position: z.number().int().min(1).max(MAX_POSITION) });
export const blockSchema = z.object({ sessionId: id, from: z.number().int().min(1).max(MAX_POSITION) });
export const sessionIdSchema = z.object({ sessionId: id });
