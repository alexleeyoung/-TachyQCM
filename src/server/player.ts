import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { blockRange, caseInfoByPosition, type CaseInfo } from "@/lib/sessions/map";
import { examDeadline, isPastDeadline } from "@/lib/sessions/time";
import { examLabel } from "@/lib/sessions/exams";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { commentCountsFor } from "@/server/comments";
import { trialOnlyYearIds } from "@/server/trial";
import type { Correction, MapEntry, OptionStats, PlayerData, PlayerLoad, PlayerQuestion } from "@/types/player";

// Session player (overview, Business Rule 5). The student never receives
// isCorrect / explanation / answerText before a question may be corrected:
// practice → once answered; exam → once the session is finished.

/** Option statistics are shown only from this many answers (spec P7). */
export const MIN_STATS_ANSWERS = 20;

const SESSION_SELECT = {
  id: true,
  userId: true,
  name: true,
  mode: true,
  timing: true,
  timeLimitMinutes: true,
  startedAt: true,
  completedAt: true,
  questionsCount: true,
  lastPosition: true,
  facultyYearId: true,
  facultyYear: {
    select: { facultyId: true, faculty: { select: { slug: true } }, studyYear: { select: { name: true, slug: true } } },
  },
} satisfies Prisma.StudySessionSelect;

export type OwnedSession = Prisma.StudySessionGetPayload<{ select: typeof SESSION_SELECT }>;

/** The user's session, or null; `locked` when its year isn't accessible anymore (computed, never stored). */
export async function loadOwnedSession(
  userId: string,
  sessionId: string,
): Promise<{ session: OwnedSession; locked: boolean } | null> {
  // The access rules depend on the session's faculty, so the session is read first.
  // TODO(faculty-3): with the faculty from the URL, read both in parallel again.
  const session = await prisma.studySession.findFirst({ where: { id: sessionId, userId }, select: SESSION_SELECT });
  if (!session) return null;
  const accessible = await getAccessibleFacultyYearIds(userId, session.facultyYear.facultyId);
  return { session, locked: !accessible.includes(session.facultyYearId) };
}

/** Name and slug of the session's level ("3ème année"). */
function sessionYear(session: OwnedSession) {
  return session.facultyYear.studyYear;
}

export function deadlineOf(session: Pick<OwnedSession, "timing" | "startedAt" | "timeLimitMinutes">): Date | null {
  return session.timing === "EXAM" ? examDeadline(session.startedAt, session.timeLimitMinutes) : null;
}

/** May the correction of a question be shown? */
function revealable(session: Pick<OwnedSession, "timing" | "completedAt">, answeredAt: Date | null): boolean {
  return session.completedAt !== null || (session.timing === "PRACTICE" && answeredAt !== null);
}

// ------------------------------------------------------------
// Finishing
// ------------------------------------------------------------

/**
 * Marks the session completed (once: claim on completedAt IS NULL), recomputes
 * correctCount and, for exams, adds the graded answers to UserCourseStat
 * (practice answers were counted when validated).
 */
export async function finishOwnedSession(session: Pick<OwnedSession, "id" | "userId" | "timing">, now = new Date()) {
  await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.studySession.updateMany({
        where: { id: session.id, completedAt: null },
        data: { completedAt: now },
      });
      if (claimed.count === 0) return;

      const graded = await tx.sessionQuestion.findMany({
        where: { sessionId: session.id, answeredAt: { not: null }, isCorrect: { not: null } },
        select: { isCorrect: true, question: { select: { courseId: true } } },
      });
      if (session.timing === "EXAM") {
        const perCourse = new Map<string, { answered: number; correct: number }>();
        for (const g of graded) {
          const c = perCourse.get(g.question.courseId) ?? { answered: 0, correct: 0 };
          c.answered++;
          if (g.isCorrect) c.correct++;
          perCourse.set(g.question.courseId, c);
        }
        for (const [courseId, c] of perCourse) {
          await tx.userCourseStat.upsert({
            where: { userId_courseId: { userId: session.userId, courseId } },
            create: { userId: session.userId, courseId, answeredCount: c.answered, correctCount: c.correct, lastAnsweredAt: now },
            update: { answeredCount: { increment: c.answered }, correctCount: { increment: c.correct }, lastAnsweredAt: now },
          });
        }
      }
      await tx.studySession.update({
        where: { id: session.id },
        data: { correctCount: graded.filter((g) => g.isCorrect).length },
      });
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

/** An exam past its deadline (+ grace) is finished on the next request, even if the client never asked. */
export async function finishIfTimeUp(session: OwnedSession, now = new Date()): Promise<boolean> {
  if (session.completedAt || !isPastDeadline(deadlineOf(session), now)) return false;
  await finishOwnedSession(session, now);
  return true;
}

// ------------------------------------------------------------
// Option statistics
// ------------------------------------------------------------

/** Share of answers that picked each option, for questions with at least `minAnswers` answers (the player: MIN_STATS_ANSWERS). */
export async function getOptionStats(questionIds: string[], minAnswers = MIN_STATS_ANSWERS): Promise<Map<string, OptionStats>> {
  const result = new Map<string, OptionStats>();
  if (questionIds.length === 0) return result;
  const answered = Prisma.sql`sq.question_id IN (${Prisma.join(questionIds)})
    AND sq.answered_at IS NOT NULL AND cardinality(sq.selected_options) > 0`;
  const [totals, labels] = await Promise.all([
    prisma.$queryRaw<{ questionId: string; total: number }[]>`
      SELECT sq.question_id AS "questionId", COUNT(*)::int AS "total"
      FROM session_questions sq WHERE ${answered} GROUP BY 1`,
    prisma.$queryRaw<{ questionId: string; label: string; count: number }[]>`
      SELECT sq.question_id AS "questionId", l.label AS "label", COUNT(*)::int AS "count"
      FROM session_questions sq CROSS JOIN LATERAL unnest(sq.selected_options) AS l(label)
      WHERE ${answered} GROUP BY 1, 2`,
  ]);
  for (const t of totals) {
    if (t.total >= minAnswers) result.set(t.questionId, { total: t.total, byLabel: {} });
  }
  for (const l of labels) {
    const stats = result.get(l.questionId);
    if (stats) stats.byLabel[l.label] = Math.round((l.count / stats.total) * 100);
  }
  return result;
}

// ------------------------------------------------------------
// Question content
// ------------------------------------------------------------

export interface CorrectionSource {
  explanation: string | null;
  answerText: string | null;
  options: { label: string; isCorrect: boolean }[];
}

export function buildCorrection(
  source: CorrectionSource,
  isCorrect: boolean | null,
  stats: OptionStats | null,
  commentCount: number | null = null,
): Correction {
  return {
    correctLabels: source.options.filter((o) => o.isCorrect).map((o) => o.label).sort(),
    isCorrect,
    explanation: source.explanation,
    modelAnswer: source.answerText,
    optionStats: stats,
    commentCount,
  };
}

/** Count of one question from `commentCountsFor` (null map = comments off). */
export function commentCountOf(counts: Map<string, number> | null, questionId: string): number | null {
  return counts ? (counts.get(questionId) ?? 0) : null;
}

/** Questions of positions [from, to]: content always, the correction only when it may be shown. */
async function loadQuestions(userId: string, session: OwnedSession, from: number, to: number): Promise<PlayerQuestion[]> {
  const rows = await prisma.sessionQuestion.findMany({
    where: { sessionId: session.id, position: { gte: from, lte: to } },
    orderBy: { position: "asc" },
    select: {
      position: true,
      selectedOptions: true,
      answerText: true,
      isCorrect: true,
      answeredAt: true,
      eliminatedOptions: true,
      confidence: true,
      question: {
        select: {
          id: true,
          questionType: true,
          statement: true,
          imageUrl: true,
          imageAlt: true,
          course: { select: { name: true } },
          exam: { select: { examYear: true, period: true, kind: true, module: { select: { name: true } } } },
          clinicalCase: { select: { id: true, statement: true, imageUrl: true, imageAlt: true } },
          options: { select: { label: true, text: true }, orderBy: { label: "asc" } },
        },
      },
    },
  });
  const ids = rows.map((r) => r.question.id);
  const revealIds = rows.filter((r) => revealable(session, r.answeredAt)).map((r) => r.question.id);
  const choiceRevealIds = rows
    .filter((r) => revealable(session, r.answeredAt) && r.question.questionType !== "QROC")
    .map((r) => r.question.id);

  const [secrets, favorites, notes, stats, comments] = await Promise.all([
    revealIds.length > 0
      ? prisma.question.findMany({
          where: { id: { in: revealIds } },
          select: { id: true, explanation: true, answerText: true, options: { select: { label: true, isCorrect: true } } },
        })
      : [],
    prisma.favorite.findMany({ where: { userId, questionId: { in: ids } }, select: { questionId: true } }),
    prisma.questionNote.findMany({ where: { userId, questionId: { in: ids } }, select: { questionId: true, note: true } }),
    getOptionStats(choiceRevealIds),
    commentCountsFor(userId, revealIds),
  ]);
  const secretById = new Map(secrets.map((s) => [s.id, s]));
  const favoriteIds = new Set(favorites.map((f) => f.questionId));
  const noteById = new Map(notes.map((n) => [n.questionId, n.note]));

  return rows.map((r): PlayerQuestion => {
    const q = r.question;
    const secret = secretById.get(q.id);
    return {
      position: r.position,
      questionId: q.id,
      type: q.questionType,
      statement: q.statement,
      imageUrl: q.imageUrl,
      imageAlt: q.imageAlt,
      options: q.options,
      courseName: q.course.name,
      examLabel: examLabel({ ...q.exam, moduleName: q.exam.module.name }),
      clinicalCase: q.clinicalCase,
      favorite: favoriteIds.has(q.id),
      note: noteById.get(q.id) ?? null,
      answer: {
        selected: r.selectedOptions,
        text: r.answerText ?? "",
        eliminated: r.eliminatedOptions,
        confidence: r.confidence,
        answered: r.answeredAt !== null,
      },
      correction: secret ? buildCorrection(secret, r.isCorrect, stats.get(q.id) ?? null, commentCountOf(comments, q.id)) : null,
    };
  });
}

// ------------------------------------------------------------
// Page data
// ------------------------------------------------------------

const MAP_SELECT = {
  position: true,
  questionId: true,
  answeredAt: true,
  isCorrect: true,
  isFlagged: true,
  timeSpentSec: true,
  question: { select: { questionType: true, clinicalCaseId: true } },
} satisfies Prisma.SessionQuestionSelect;

type MapRow = Prisma.SessionQuestionGetPayload<{ select: typeof MAP_SELECT }>;

function toMapEntry(session: OwnedSession, r: MapRow): MapEntry {
  const showResult = r.answeredAt !== null && revealable(session, r.answeredAt);
  return {
    position: r.position,
    questionId: r.questionId,
    type: r.question.questionType,
    caseId: r.question.clinicalCaseId,
    answered: r.answeredAt !== null,
    flagged: r.isFlagged,
    result: !showResult ? null : r.isCorrect === null ? "pending" : r.isCorrect ? "correct" : "wrong",
  };
}

async function loadMap(sessionId: string): Promise<MapRow[]> {
  return prisma.sessionQuestion.findMany({ where: { sessionId }, orderBy: { position: "asc" }, select: MAP_SELECT });
}

/**
 * Everything the player page needs: session, question map and the first block of questions.
 * `facultySlug` is the URL faculty: a session belongs to one faculty, so another one gives
 * "moved" (checked before anything is written, e.g. `startedAt`).
 */
export async function getPlayerData(
  userId: string,
  facultySlug: string,
  sessionId: string,
  requestedPosition: number | null,
): Promise<PlayerLoad> {
  const owned = await loadOwnedSession(userId, sessionId);
  if (!owned) return { status: "not-found" };
  let { session } = owned;
  const sessionFaculty = session.facultyYear.faculty.slug;
  if (sessionFaculty !== facultySlug) return { status: "moved", facultySlug: sessionFaculty };
  if (owned.locked) {
    const fromTrial = (await trialOnlyYearIds(userId, [session.facultyYearId])).size > 0;
    return { status: "locked", name: session.name, year: sessionYear(session), fromTrial };
  }

  const now = new Date();
  if (!session.startedAt) {
    // Only the first opening sets it (two tabs can't move an exam's start)
    await prisma.studySession.updateMany({ where: { id: session.id, startedAt: null }, data: { startedAt: now } });
    session = await prisma.studySession.findUniqueOrThrow({ where: { id: session.id }, select: SESSION_SELECT });
  }
  if (await finishIfTimeUp(session, now)) {
    session = await prisma.studySession.findUniqueOrThrow({ where: { id: session.id }, select: SESSION_SELECT });
  }

  const rows = await loadMap(session.id);
  const map = rows.map((r) => toMapEntry(session, r));
  const timed = rows.filter((r) => r.answeredAt !== null && r.timeSpentSec !== null);
  const totalTimeSec = timed.reduce((n, r) => n + (r.timeSpentSec ?? 0), 0);

  const count = map.length;
  const fallback = session.completedAt ? 1 : Math.max(1, session.lastPosition);
  const wanted = requestedPosition ?? fallback;
  const startPosition = count === 0 ? 1 : Math.min(Math.max(1, wanted), count);

  const { from, to } = blockRange(map, startPosition);
  const questions = count === 0 ? [] : await loadQuestions(userId, session, from, to);
  const deadline = deadlineOf(session);

  const data: PlayerData = {
    session: {
      id: session.id,
      name: session.name,
      mode: session.mode,
      timing: session.timing,
      timeLimitMinutes: session.timeLimitMinutes,
      deadline: deadline?.toISOString() ?? null,
      completedAt: session.completedAt?.toISOString() ?? null,
      serverNow: now.toISOString(),
      questionsCount: count,
      year: sessionYear(session),
      avgSecondsPerQuestion: timed.length >= 3 ? Math.round(totalTimeSec / timed.length) : null,
      totalTimeSec,
    },
    map,
    questions,
    startPosition,
  };
  return { status: "ok", data };
}

/**
 * One question of a session as the player shows it, with its case info (discussion page, part 4).
 * The caller checked that the session is the user's, open, and that the question may be corrected.
 */
export async function loadSessionQuestion(
  userId: string,
  session: OwnedSession,
  position: number,
): Promise<{ question: PlayerQuestion; total: number; caseInfo: CaseInfo | null } | null> {
  const [rows, questions] = await Promise.all([loadMap(session.id), loadQuestions(userId, session, position, position)]);
  const question = questions[0];
  if (!question) return null;
  const caseInfo = caseInfoByPosition(rows.map((r) => toMapEntry(session, r))).get(position) ?? null;
  return { question, total: rows.length, caseInfo };
}

export type BlockOutcome ={ ok: true; questions: PlayerQuestion[] } | { ok: false; reason: "not-found" | "locked" };

/** Next block of questions (20 positions, a clinical case never split). */
export async function getQuestionBlock(userId: string, sessionId: string, from: number): Promise<BlockOutcome> {
  const owned = await loadOwnedSession(userId, sessionId);
  if (!owned) return { ok: false, reason: "not-found" };
  if (owned.locked) return { ok: false, reason: "locked" };
  const rows = await loadMap(sessionId);
  const range = blockRange(rows.map((r) => toMapEntry(owned.session, r)), from);
  return { ok: true, questions: await loadQuestions(userId, owned.session, range.from, range.to) };
}
