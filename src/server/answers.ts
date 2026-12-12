import "server-only";

import { prisma } from "@/lib/prisma";
import { gradeChoice, selectionError, type SelectionError } from "@/lib/sessions/grading";
import { MAX_QUESTION_SECONDS } from "@/lib/sessions/time";
import { commentCountsFor } from "@/server/comments";
import { buildCorrection, commentCountOf, finishIfTimeUp, finishOwnedSession, getOptionStats, loadOwnedSession, type OwnedSession } from "@/server/player";
import type { CorrectionSource } from "@/server/player";
import type { ConfidenceLevel, Correction, MapResult, Timing } from "@/types/player";

export type PlayerFailure =
  | { ok: false; reason: "not-found" | "locked" | "completed" | "time-up" | "mode" | "not-answered" }
  | { ok: false; reason: "selection"; error: SelectionError };

type Guard = { ok: true; session: OwnedSession } | PlayerFailure;

/** The user's session, accessible and not finished; for EXAM, also before the deadline (+ grace). */
async function openSession(userId: string, sessionId: string, timing?: Timing): Promise<Guard> {
  const owned = await loadOwnedSession(userId, sessionId);
  if (!owned) return { ok: false, reason: "not-found" };
  if (owned.locked) return { ok: false, reason: "locked" };
  const { session } = owned;
  if (session.completedAt) return { ok: false, reason: "completed" };
  if (timing && session.timing !== timing) return { ok: false, reason: "mode" };
  if (await finishIfTimeUp(session)) return { ok: false, reason: "time-up" };
  return { ok: true, session };
}

/** Owned and accessible (finished sessions too). */
async function ownedSession(userId: string, sessionId: string): Promise<Guard> {
  const owned = await loadOwnedSession(userId, sessionId);
  if (!owned) return { ok: false, reason: "not-found" };
  if (owned.locked) return { ok: false, reason: "locked" };
  return { ok: true, session: owned.session };
}

function loadSessionQuestion(sessionId: string, questionId: string) {
  return prisma.sessionQuestion.findUnique({
    where: { sessionId_questionId: { sessionId, questionId } },
    select: {
      position: true,
      answeredAt: true,
      isCorrect: true,
      timeSpentSec: true,
      question: {
        select: {
          questionType: true,
          courseId: true,
          explanation: true,
          answerText: true,
          options: { select: { label: true, isCorrect: true } },
        },
      },
    },
  });
}

const seconds = (s: number) => Math.min(MAX_QUESTION_SECONDS, Math.max(0, Math.round(s)));

function resultOf(isCorrect: boolean | null): MapResult {
  return isCorrect === null ? "pending" : isCorrect ? "correct" : "wrong";
}

async function statsFor(questionId: string) {
  return (await getOptionStats([questionId])).get(questionId) ?? null;
}

/** Comment count shown on the correction (null: comments off for this student). */
async function commentsFor(userId: string, questionId: string) {
  return commentCountOf(await commentCountsFor(userId, [questionId]), questionId);
}

/** Correction of a QCM / QCS answer, with its option statistics and comment count. */
async function choiceCorrection(userId: string, source: CorrectionSource, questionId: string, isCorrect: boolean | null) {
  const [stats, comments] = await Promise.all([statsFor(questionId), commentsFor(userId, questionId)]);
  return buildCorrection(source, isCorrect, stats, comments);
}

// ------------------------------------------------------------
// Practice: validate a QCM / QCS answer
// ------------------------------------------------------------

export interface ChoiceAnswerInput {
  sessionId: string;
  questionId: string;
  selected: string[];
  eliminated: string[];
  confidence: ConfidenceLevel | null;
  timeSpentSec: number;
}

export type CorrectionOutcome = { ok: true; correction: Correction; result: MapResult } | PlayerFailure;

/**
 * Grades on the server, then in one transaction: the answer (claimed once), the
 * course stats and the session counters. Answering twice returns the stored correction (P1).
 */
export async function submitAnswer(userId: string, input: ChoiceAnswerInput): Promise<CorrectionOutcome> {
  const guard = await openSession(userId, input.sessionId, "PRACTICE");
  if (!guard.ok) return guard;
  const sq = await loadSessionQuestion(input.sessionId, input.questionId);
  if (!sq) return { ok: false, reason: "not-found" };
  const q = sq.question;
  if (q.questionType === "QROC") return { ok: false, reason: "mode" };

  const stored = async (): Promise<CorrectionOutcome> => {
    const fresh = await loadSessionQuestion(input.sessionId, input.questionId);
    const isCorrect = fresh?.isCorrect ?? null;
    return { ok: true, correction: await choiceCorrection(userId, q, input.questionId, isCorrect), result: resultOf(isCorrect) };
  };
  if (sq.answeredAt) return stored();

  const error = selectionError(q.questionType, q.options.map((o) => o.label), input.selected, input.eliminated);
  if (error) return { ok: false, reason: "selection", error };
  const correctLabels = q.options.filter((o) => o.isCorrect).map((o) => o.label);
  const isCorrect = gradeChoice(correctLabels, input.selected);
  const now = new Date();

  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.sessionQuestion.updateMany({
      where: { sessionId: input.sessionId, questionId: input.questionId, answeredAt: null },
      data: {
        selectedOptions: [...input.selected].sort(),
        eliminatedOptions: input.eliminated,
        confidence: input.confidence,
        isCorrect,
        answeredAt: now,
        timeSpentSec: seconds(input.timeSpentSec),
      },
    });
    if (claim.count === 0) return false;
    await tx.userCourseStat.upsert({
      where: { userId_courseId: { userId, courseId: q.courseId } },
      create: { userId, courseId: q.courseId, answeredCount: 1, correctCount: isCorrect ? 1 : 0, lastAnsweredAt: now },
      update: { answeredCount: { increment: 1 }, correctCount: { increment: isCorrect ? 1 : 0 }, lastAnsweredAt: now },
    });
    await tx.studySession.update({
      where: { id: input.sessionId },
      data: { lastPosition: sq.position, correctCount: { increment: isCorrect ? 1 : 0 } },
    });
    return true;
  });
  if (!claimed) return stored();
  return { ok: true, correction: await choiceCorrection(userId, q, input.questionId, isCorrect), result: resultOf(isCorrect) };
}

// ------------------------------------------------------------
// Practice: correct a whole clinical case at once ("Voir les réponses")
// ------------------------------------------------------------

export interface CaseAnswerInput {
  questionId: string;
  selected: string[];
  eliminated: string[];
  confidence: ConfidenceLevel | null;
  text: string;
  timeSpentSec: number;
}

export interface CaseAnswersInput {
  sessionId: string;
  caseId: string;
  answers: CaseAnswerInput[];
}

export type CaseOutcome =
  | { ok: true; corrections: { questionId: string; correction: Correction; result: MapResult }[] }
  | PlayerFailure;

interface CaseRow {
  questionId: string;
  position: number;
  answeredAt: Date | null;
  isCorrect: boolean | null;
  question: {
    questionType: "QCM" | "QCS" | "QROC";
    courseId: string;
    clinicalCaseId: string | null;
    explanation: string | null;
    answerText: string | null;
    options: { label: string; isCorrect: boolean }[];
  };
}

/** What gets written for one question of the case (null isCorrect: QROC waiting for the self-assessment). */
function gradeCaseAnswer(row: CaseRow, a: CaseAnswerInput): { ok: true; isCorrect: boolean | null } | PlayerFailure {
  const q = row.question;
  if (q.questionType === "QROC") return { ok: true, isCorrect: a.text.trim() ? null : false };
  if (a.selected.length === 0) return { ok: true, isCorrect: false }; // C3: no answer counts wrong
  const error = selectionError(q.questionType, q.options.map((o) => o.label), a.selected, a.eliminated);
  if (error) return { ok: false, reason: "selection", error };
  return { ok: true, isCorrect: gradeChoice(q.options.filter((o) => o.isCorrect).map((o) => o.label), a.selected) };
}

/**
 * Grades every sent question of one clinical case, then in one transaction claims the
 * unanswered ones (a single UPDATE), adds the course stats and the session counters.
 * Questions answered before (or meanwhile) keep their stored answer and are never counted twice.
 */
export async function submitCaseAnswers(userId: string, input: CaseAnswersInput): Promise<CaseOutcome> {
  const guard = await openSession(userId, input.sessionId, "PRACTICE");
  if (!guard.ok) return guard;
  const ids = input.answers.map((a) => a.questionId);
  const rows: CaseRow[] = await prisma.sessionQuestion.findMany({
    where: { sessionId: input.sessionId, questionId: { in: ids } },
    select: {
      questionId: true,
      position: true,
      answeredAt: true,
      isCorrect: true,
      question: {
        select: {
          questionType: true,
          courseId: true,
          clinicalCaseId: true,
          explanation: true,
          answerText: true,
          options: { select: { label: true, isCorrect: true } },
        },
      },
    },
  });
  // Every question must be in this session and in this case
  if (rows.length !== ids.length || rows.some((r) => r.question.clinicalCaseId !== input.caseId)) return { ok: false, reason: "not-found" };

  const byId = new Map(rows.map((r) => [r.questionId, r]));
  const grades = new Map<string, boolean | null>();
  for (const a of input.answers) {
    const row = byId.get(a.questionId)!;
    if (row.answeredAt) continue;
    const graded = gradeCaseAnswer(row, a);
    if (!graded.ok) return graded;
    grades.set(a.questionId, graded.isCorrect);
  }

  const now = new Date();
  const toClaim = input.answers.filter((a) => grades.has(a.questionId));
  const payload = JSON.stringify(
    toClaim.map((a) => {
      const qroc = byId.get(a.questionId)!.question.questionType === "QROC";
      return {
        question_id: a.questionId,
        selected: qroc ? [] : [...a.selected].sort(),
        eliminated: qroc ? [] : a.eliminated,
        confidence: qroc ? null : a.confidence,
        answer_text: qroc && a.text.trim() ? a.text.trim() : null,
        is_correct: grades.get(a.questionId),
        time_spent_sec: seconds(a.timeSpentSec),
      };
    }),
  );

  const claimedIds = new Set<string>();
  if (toClaim.length > 0) {
    await prisma.$transaction(
      async (tx) => {
        const claimed = await tx.$queryRaw<{ questionId: string }[]>`
          UPDATE session_questions sq SET
            selected_options = v.selected,
            eliminated_options = v.eliminated,
            confidence = v.confidence::"Confidence",
            answer_text = v.answer_text,
            is_correct = v.is_correct,
            answered_at = ${now},
            time_spent_sec = v.time_spent_sec
          FROM jsonb_to_recordset(${payload}::jsonb) AS v(
            question_id text, selected text[], eliminated text[], confidence text,
            answer_text text, is_correct boolean, time_spent_sec int)
          WHERE sq.session_id = ${input.sessionId} AND sq.question_id = v.question_id AND sq.answered_at IS NULL
          RETURNING sq.question_id AS "questionId"`;
        for (const c of claimed) claimedIds.add(c.questionId);

        // Stats: graded questions only (a QROC counts once self-assessed)
        const perCourse = new Map<string, { answered: number; correct: number }>();
        let correct = 0;
        for (const id of claimedIds) {
          const isCorrect = grades.get(id);
          if (isCorrect === null || isCorrect === undefined) continue;
          const courseId = byId.get(id)!.question.courseId;
          const c = perCourse.get(courseId) ?? { answered: 0, correct: 0 };
          c.answered++;
          if (isCorrect) {
            c.correct++;
            correct++;
          }
          perCourse.set(courseId, c);
        }
        for (const [courseId, c] of perCourse) {
          await tx.userCourseStat.upsert({
            where: { userId_courseId: { userId, courseId } },
            create: { userId, courseId, answeredCount: c.answered, correctCount: c.correct, lastAnsweredAt: now },
            update: { answeredCount: { increment: c.answered }, correctCount: { increment: c.correct }, lastAnsweredAt: now },
          });
        }
        if (claimedIds.size > 0) {
          await tx.studySession.update({
            where: { id: input.sessionId },
            data: { lastPosition: Math.max(...rows.map((r) => r.position)), correctCount: { increment: correct } },
          });
        }
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
  }

  // Stored answers for the questions not claimed here (answered before or meanwhile)
  const unclaimed = ids.filter((id) => !claimedIds.has(id));
  const stored = unclaimed.length
    ? await prisma.sessionQuestion.findMany({ where: { sessionId: input.sessionId, questionId: { in: unclaimed } }, select: { questionId: true, isCorrect: true } })
    : [];
  const storedById = new Map(stored.map((s) => [s.questionId, s.isCorrect]));
  const [stats, comments] = await Promise.all([
    getOptionStats(rows.filter((r) => r.question.questionType !== "QROC").map((r) => r.questionId)),
    commentCountsFor(userId, ids),
  ]);

  return {
    ok: true,
    corrections: input.answers.map((a) => {
      const row = byId.get(a.questionId)!;
      const isCorrect = claimedIds.has(a.questionId) ? (grades.get(a.questionId) ?? null) : (storedById.get(a.questionId) ?? null);
      const qStats = row.question.questionType === "QROC" ? null : (stats.get(a.questionId) ?? null);
      return { questionId: a.questionId, correction: buildCorrection(row.question, isCorrect, qStats, commentCountOf(comments, a.questionId)), result: resultOf(isCorrect) };
    }),
  };
}

// ------------------------------------------------------------
// Exam: save (graded, never returned) until the end (P2)
// ------------------------------------------------------------

export type SaveOutcome = { ok: true; answered: boolean } | PlayerFailure;

export async function saveExamAnswer(userId: string, input: ChoiceAnswerInput): Promise<SaveOutcome> {
  const guard = await openSession(userId, input.sessionId, "EXAM");
  if (!guard.ok) return guard;
  const sq = await loadSessionQuestion(input.sessionId, input.questionId);
  if (!sq) return { ok: false, reason: "not-found" };
  const q = sq.question;
  if (q.questionType === "QROC") return { ok: false, reason: "mode" };
  const timeSpentSec = seconds((sq.timeSpentSec ?? 0) + input.timeSpentSec);
  const where = { sessionId_questionId: { sessionId: input.sessionId, questionId: input.questionId } };

  if (input.selected.length === 0) {
    await prisma.sessionQuestion.update({
      where,
      data: { selectedOptions: [], isCorrect: null, answeredAt: null, eliminatedOptions: input.eliminated, confidence: input.confidence, timeSpentSec },
    });
    return { ok: true, answered: false };
  }
  const error = selectionError(q.questionType, q.options.map((o) => o.label), input.selected, input.eliminated);
  if (error) return { ok: false, reason: "selection", error };
  const isCorrect = gradeChoice(q.options.filter((o) => o.isCorrect).map((o) => o.label), input.selected);
  await prisma.sessionQuestion.update({
    where,
    data: {
      selectedOptions: [...input.selected].sort(),
      eliminatedOptions: input.eliminated,
      confidence: input.confidence,
      isCorrect,
      answeredAt: new Date(),
      timeSpentSec,
    },
  });
  return { ok: true, answered: true };
}

// ------------------------------------------------------------
// QROC: reveal the model answer, then self-assessment
// ------------------------------------------------------------

export interface QrocInput {
  sessionId: string;
  questionId: string;
  text: string;
  timeSpentSec: number;
}

export type QrocOutcome = { ok: true; answered: true; correction: Correction | null; result: MapResult } | PlayerFailure;

/** Practice: saves the text once and returns the model answer. Exam: saves (overwrites) the text only. */
export async function submitQroc(userId: string, input: QrocInput): Promise<QrocOutcome> {
  const guard = await openSession(userId, input.sessionId);
  if (!guard.ok) return guard;
  const { session } = guard;
  const sq = await loadSessionQuestion(input.sessionId, input.questionId);
  if (!sq) return { ok: false, reason: "not-found" };
  if (sq.question.questionType !== "QROC") return { ok: false, reason: "mode" };
  const now = new Date();

  if (session.timing === "EXAM") {
    await prisma.sessionQuestion.update({
      where: { sessionId_questionId: { sessionId: input.sessionId, questionId: input.questionId } },
      data: { answerText: input.text, answeredAt: now, timeSpentSec: seconds((sq.timeSpentSec ?? 0) + input.timeSpentSec) },
    });
    return { ok: true, answered: true, correction: null, result: null };
  }

  if (!sq.answeredAt) {
    await prisma.$transaction([
      prisma.sessionQuestion.updateMany({
        where: { sessionId: input.sessionId, questionId: input.questionId, answeredAt: null },
        data: { answerText: input.text, answeredAt: now, timeSpentSec: seconds(input.timeSpentSec) },
      }),
      prisma.studySession.update({ where: { id: input.sessionId }, data: { lastPosition: sq.position } }),
    ]);
  }
  const isCorrect = sq.answeredAt ? sq.isCorrect : null;
  const comments = await commentsFor(userId, input.questionId);
  return { ok: true, answered: true, correction: buildCorrection(sq.question, isCorrect, null, comments), result: resultOf(isCorrect) };
}

export interface SelfAssessInput {
  sessionId: string;
  questionId: string;
  correct: boolean;
}

/** "J'avais juste / faux": practice once revealed, exam once finished. Counted once in the stats. */
export async function selfAssessQroc(userId: string, input: SelfAssessInput): Promise<CorrectionOutcome> {
  const guard = await ownedSession(userId, input.sessionId);
  if (!guard.ok) return guard;
  const { session } = guard;
  if (session.timing === "EXAM" && !session.completedAt) return { ok: false, reason: "mode" };
  const sq = await loadSessionQuestion(input.sessionId, input.questionId);
  if (!sq) return { ok: false, reason: "not-found" };
  const q = sq.question;
  if (q.questionType !== "QROC") return { ok: false, reason: "mode" };
  if (!sq.answeredAt) return { ok: false, reason: "not-answered" };

  const now = new Date();
  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.sessionQuestion.updateMany({
      where: { sessionId: input.sessionId, questionId: input.questionId, answeredAt: { not: null }, isCorrect: null },
      data: { isCorrect: input.correct },
    });
    if (claim.count === 0) return false;
    const inc = input.correct ? 1 : 0;
    await tx.userCourseStat.upsert({
      where: { userId_courseId: { userId, courseId: q.courseId } },
      create: { userId, courseId: q.courseId, answeredCount: 1, correctCount: inc, lastAnsweredAt: now },
      update: { answeredCount: { increment: 1 }, correctCount: { increment: inc }, lastAnsweredAt: now },
    });
    await tx.studySession.update({ where: { id: input.sessionId }, data: { correctCount: { increment: inc } } });
    return true;
  });
  const isCorrect = claimed ? input.correct : sq.isCorrect;
  const comments = await commentsFor(userId, input.questionId);
  return { ok: true, correction: buildCorrection(q, isCorrect, null, comments), result: resultOf(isCorrect) };
}

// ------------------------------------------------------------
// Drafts, flag, position, finish
// ------------------------------------------------------------

export interface DraftInput {
  sessionId: string;
  questionId: string;
  eliminated: string[];
  confidence: ConfidenceLevel | null;
}

/** Crossed-out options and confidence before the question is corrected (P5). */
export async function saveDraft(userId: string, input: DraftInput): Promise<{ ok: true } | PlayerFailure> {
  const guard = await openSession(userId, input.sessionId);
  if (!guard.ok) return guard;
  await prisma.sessionQuestion.updateMany({
    where: {
      sessionId: input.sessionId,
      questionId: input.questionId,
      // practice: only until validated; exam: until the end
      ...(guard.session.timing === "PRACTICE" ? { answeredAt: null } : {}),
    },
    data: { eliminatedOptions: input.eliminated, confidence: input.confidence },
  });
  return { ok: true };
}

export async function setFlag(
  userId: string,
  input: { sessionId: string; questionId: string; flagged: boolean },
): Promise<{ ok: true } | PlayerFailure> {
  const guard = await ownedSession(userId, input.sessionId);
  if (!guard.ok) return guard;
  const updated = await prisma.sessionQuestion.updateMany({
    where: { sessionId: input.sessionId, questionId: input.questionId },
    data: { isFlagged: input.flagged },
  });
  return updated.count === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

/** Where the student is, for "Reprendre" (only while the session is open). */
export async function updateLastPosition(userId: string, input: { sessionId: string; position: number }) {
  await prisma.studySession.updateMany({
    where: { id: input.sessionId, userId, completedAt: null, questionsCount: { gte: input.position } },
    data: { lastPosition: input.position },
  });
}

export async function finishSession(userId: string, sessionId: string): Promise<{ ok: true } | PlayerFailure> {
  const guard = await ownedSession(userId, sessionId);
  if (!guard.ok) return guard;
  await finishOwnedSession(guard.session);
  return { ok: true };
}
