import "server-only";

import { prisma } from "@/lib/prisma";
import { loadOwnedSession } from "@/server/player";
import type { ReportReasonCode } from "@/types/player";

// Favorites, private notes and reports, from the player. The question must be
// in one of the student's own sessions, of a year they can still open.

export type ExtraFailure = { ok: false; reason: "not-found" | "locked" | "already-reported" };

async function canUse(userId: string, sessionId: string, questionId: string): Promise<{ ok: true } | ExtraFailure> {
  const owned = await loadOwnedSession(userId, sessionId);
  if (!owned) return { ok: false, reason: "not-found" };
  if (owned.locked) return { ok: false, reason: "locked" };
  const inSession = await prisma.sessionQuestion.count({ where: { sessionId, questionId } });
  return inSession === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

interface Target {
  sessionId: string;
  questionId: string;
}

export async function setFavorite(userId: string, input: Target & { favorite: boolean }) {
  const check = await canUse(userId, input.sessionId, input.questionId);
  if (!check.ok) return check;
  if (input.favorite) {
    await prisma.favorite.upsert({
      where: { userId_questionId: { userId, questionId: input.questionId } },
      create: { userId, questionId: input.questionId },
      update: {},
    });
  } else {
    await prisma.favorite.deleteMany({ where: { userId, questionId: input.questionId } });
  }
  return { ok: true as const };
}

/** An empty note deletes it. */
export async function saveNote(userId: string, input: Target & { note: string }) {
  const check = await canUse(userId, input.sessionId, input.questionId);
  if (!check.ok) return check;
  if (input.note === "") {
    await prisma.questionNote.deleteMany({ where: { userId, questionId: input.questionId } });
  } else {
    await prisma.questionNote.upsert({
      where: { userId_questionId: { userId, questionId: input.questionId } },
      create: { userId, questionId: input.questionId, note: input.note },
      update: { note: input.note },
    });
  }
  return { ok: true as const };
}

/** One open report per student and question. */
export async function reportQuestion(userId: string, input: Target & { reason: ReportReasonCode; message: string }) {
  const check = await canUse(userId, input.sessionId, input.questionId);
  if (!check.ok) return check;
  const open = await prisma.questionReport.count({ where: { userId, questionId: input.questionId, status: "OPEN" } });
  if (open > 0) return { ok: false as const, reason: "already-reported" as const };
  await prisma.questionReport.create({
    data: { userId, questionId: input.questionId, reason: input.reason, message: input.message || null },
  });
  return { ok: true as const };
}
