"use server";

import type { z } from "zod";

import { SELECTION_ERRORS } from "@/lib/sessions/grading";
import {
  blockSchema,
  caseAnswersSchema,
  choiceAnswerSchema,
  draftSchema,
  favoriteSchema,
  flagSchema,
  noteSchema,
  positionSchema,
  qrocSchema,
  reportSchema,
  selfAssessSchema,
  sessionIdSchema,
} from "@/lib/validations/player";
import {
  finishSession,
  saveDraft,
  saveExamAnswer,
  selfAssessQroc,
  setFlag,
  submitAnswer,
  submitCaseAnswers,
  submitQroc,
  updateLastPosition,
} from "@/server/answers";
import { assertActiveSession, requireUser } from "@/server/auth";
import { getQuestionBlock } from "@/server/player";
import { reportQuestion, saveNote, setFavorite } from "@/server/question-extras";
import { rateLimit, type RateLimitBucket } from "@/server/rate-limit";
import type { Correction, MapResult, PlayerQuestion } from "@/types/player";

export type PlayerFailureCode =
  | "not-found"
  | "locked"
  | "completed"
  | "time-up"
  | "mode"
  | "not-answered"
  | "already-reported"
  | "selection"
  | "invalid"
  | "rate-limited"
  | "error";

export type PlayerResult<T> = { success: true; data: T } | { success: false; error: string; code: PlayerFailureCode };

const MESSAGES: Record<Exclude<PlayerFailureCode, "selection" | "invalid">, string> = {
  "not-found": "Question introuvable. Recharge la page.",
  locked: "Ton accès à cette année a expiré. Renouvelle-le pour continuer.",
  completed: "Cette session est terminée.",
  "time-up": "Le temps est écoulé : l'examen est terminé.",
  mode: "Action impossible dans ce mode.",
  "not-answered": "Réponds d'abord à la question.",
  "already-reported": "Tu as déjà signalé cette question : l'équipe s'en occupe.",
  "rate-limited": "Trop d'actions d'un coup. Réessaie dans quelques minutes.",
  error: "Une erreur est survenue. Réessaie.",
};

type ServiceFailure = { ok: false; reason: string; error?: string };

function fail(reason: string, selection?: string): PlayerResult<never> {
  if (reason === "selection" && selection && selection in SELECTION_ERRORS) {
    return { success: false, code: "selection", error: SELECTION_ERRORS[selection as keyof typeof SELECTION_ERRORS] };
  }
  const code = (reason in MESSAGES ? reason : "error") as keyof typeof MESSAGES;
  return { success: false, code, error: MESSAGES[code] };
}

/** Auth, Zod, rate limit and error handling shared by every player action. */
async function run<S extends z.ZodType, O extends { ok: true } | ServiceFailure, D>(
  schema: S,
  input: unknown,
  bucket: RateLimitBucket,
  service: (userId: string, data: z.infer<S>) => Promise<O>,
  pick: (outcome: Extract<O, { ok: true }>) => D,
  /** Writes: a session replaced on another device is signed out first (reads skip the check). */
  writes = true,
): Promise<PlayerResult<D>> {
  const user = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { success: false, code: "invalid", error: parsed.error.issues[0]?.message ?? "Données invalides." };
  // The session check runs alongside the rate limit: no extra wait on "Valider"
  const [allowed] = await Promise.all([rateLimit(bucket, `user:${user.id}`), writes ? assertActiveSession(user) : null]);
  if (!allowed) return fail("rate-limited");
  try {
    const outcome = await service(user.id, parsed.data);
    if (!outcome.ok) {
      const failure = outcome as ServiceFailure;
      return fail(failure.reason, failure.error);
    }
    return { success: true, data: pick(outcome as Extract<O, { ok: true }>) };
  } catch (error) {
    console.error(`[player:${bucket}] failed`, error);
    return fail("error");
  }
}

const none = () => null;

export async function getQuestionBlockAction(input: unknown): Promise<PlayerResult<PlayerQuestion[]>> {
  return run(blockSchema, input, "player", (u, d) => getQuestionBlock(u, d.sessionId, d.from), (o) => o.questions, false);
}

export async function submitAnswerAction(input: unknown): Promise<PlayerResult<{ correction: Correction; result: MapResult }>> {
  return run(choiceAnswerSchema, input, "player", submitAnswer, (o) => ({ correction: o.correction, result: o.result }));
}

export async function submitCaseAnswersAction(
  input: unknown,
): Promise<PlayerResult<{ questionId: string; correction: Correction; result: MapResult }[]>> {
  return run(caseAnswersSchema, input, "player", submitCaseAnswers, (o) => o.corrections);
}

export async function saveExamAnswerAction(input: unknown): Promise<PlayerResult<{ answered: boolean }>> {
  return run(choiceAnswerSchema, input, "player", saveExamAnswer, (o) => ({ answered: o.answered }));
}

export async function submitQrocAction(
  input: unknown,
): Promise<PlayerResult<{ correction: Correction | null; result: MapResult }>> {
  return run(qrocSchema, input, "player", submitQroc, (o) => ({ correction: o.correction, result: o.result }));
}

export async function selfAssessQrocAction(input: unknown): Promise<PlayerResult<{ correction: Correction; result: MapResult }>> {
  return run(selfAssessSchema, input, "player", selfAssessQroc, (o) => ({ correction: o.correction, result: o.result }));
}

export async function saveDraftAction(input: unknown): Promise<PlayerResult<null>> {
  return run(draftSchema, input, "player", saveDraft, none);
}

export async function setFlagAction(input: unknown): Promise<PlayerResult<null>> {
  return run(flagSchema, input, "player", setFlag, none);
}

export async function updateLastPositionAction(input: unknown): Promise<PlayerResult<null>> {
  return run(
    positionSchema,
    input,
    "player",
    async (u, d) => {
      await updateLastPosition(u, d);
      return { ok: true as const };
    },
    none,
  );
}

export async function finishSessionAction(input: unknown): Promise<PlayerResult<null>> {
  return run(sessionIdSchema, input, "player", (u, d) => finishSession(u, d.sessionId), none);
}

export async function setFavoriteAction(input: unknown): Promise<PlayerResult<null>> {
  return run(favoriteSchema, input, "player", setFavorite, none);
}

export async function saveNoteAction(input: unknown): Promise<PlayerResult<null>> {
  return run(noteSchema, input, "player", saveNote, none);
}

export async function reportQuestionAction(input: unknown): Promise<PlayerResult<null>> {
  return run(reportSchema, input, "report", reportQuestion, none);
}
