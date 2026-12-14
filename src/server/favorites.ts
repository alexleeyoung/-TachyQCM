import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { excerpt } from "@/lib/admin/exams";
import { facultyPath } from "@/lib/faculty/paths";
import { FAVORITES_MAX, favoritesSessionName } from "@/lib/favorites";
import { discussionPath } from "@/lib/notifications/rules";
import { prisma } from "@/lib/prisma";
import type { QuestionKind } from "@/lib/question-types";
import { examLabel } from "@/lib/sessions/exams";
import { MAX_SESSION_COURSES } from "@/lib/validations/session";
import { canOpenFacultyYear, getAccessibleFacultyYearIds } from "@/server/access";
import { commentsEnabledFor } from "@/server/comments";
import { correctedWhere } from "@/server/discussion";
import { loadOwnedSession, loadSessionQuestion } from "@/server/player";
import { createQcmSession, type CreateOutcome } from "@/server/sessions";
import type { FavoriteDetail, FavoriteModule, FavoriteRow, FavoritesData } from "@/types/favorites";

// Favorites page (`/<faculty>/favorites`). The list carries excerpts only: options, corrections and
// explanations come from the player's own loader, with its no-spoiler rule (`getFavoriteDetail`).

/** A favorite the page may show: published, not deleted, in that faculty year. */
function shownWhere(userId: string, yearId: string): Prisma.FavoriteWhereInput {
  return { userId, question: { status: "PUBLISHED", deletedAt: null, exam: { module: { facultyYearId: yearId } } } };
}

/** The year's favorites, newest first. The caller resolved the year from the accessible ones. */
export async function listFavorites(userId: string, yearId: string): Promise<FavoritesData> {
  const favorites = await prisma.favorite.findMany({
    where: shownWhere(userId, yearId),
    orderBy: [{ createdAt: "desc" }, { questionId: "desc" }],
    take: FAVORITES_MAX + 1,
    select: {
      createdAt: true,
      question: {
        select: {
          id: true,
          questionType: true,
          clinicalCaseId: true,
          statement: true,
          course: { select: { name: true } },
          exam: { select: { examYear: true, period: true, kind: true, module: { select: { id: true, name: true, sortOrder: true } } } },
        },
      },
    },
  });
  const shown = favorites.slice(0, FAVORITES_MAX);
  const notes = await prisma.questionNote.findMany({
    where: { userId, questionId: { in: shown.map((f) => f.question.id) } },
    select: { questionId: true, note: true },
  });
  const noteById = new Map(notes.map((n) => [n.questionId, n.note]));

  const modules = new Map<string, FavoriteModule & { sortOrder: number }>();
  const rows = shown.map(({ createdAt, question: q }): FavoriteRow => {
    const m = q.exam.module;
    modules.set(m.id, { id: m.id, name: m.name, sortOrder: m.sortOrder });
    const kind: QuestionKind = q.clinicalCaseId ? "CAS_CLINIQUE" : q.questionType;
    return {
      questionId: q.id,
      kind,
      moduleId: m.id,
      moduleName: m.name,
      courseName: q.course.name,
      examLabel: examLabel({ ...q.exam, moduleName: m.name }),
      excerpt: excerpt(q.statement, 220),
      note: noteById.get(q.id) ?? null,
      createdAt: createdAt.toISOString(),
    };
  });
  const sorted = [...modules.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "fr"));
  return { rows, modules: sorted.map(({ id, name }) => ({ id, name })), truncated: favorites.length > FAVORITES_MAX };
}

/** Removes a favorite; returns when it was starred, for "Annuler". */
export async function removeFavorite(userId: string, questionId: string): Promise<{ ok: true; createdAt: Date | null }> {
  const rows = await prisma.$queryRaw<{ created_at: Date }[]>`
    DELETE FROM favorites WHERE user_id = ${userId} AND question_id = ${questionId} RETURNING created_at`;
  return { ok: true, createdAt: rows[0]?.created_at ?? null };
}

/** "Annuler": the favorite back with its date, only on a question the student can open. */
export async function restoreFavorite(
  userId: string,
  input: { questionId: string; createdAt: Date },
): Promise<{ ok: true } | { ok: false; reason: "not-found" }> {
  const question = await prisma.question.findFirst({
    where: { id: input.questionId, status: "PUBLISHED", deletedAt: null },
    select: { exam: { select: { module: { select: { facultyYearId: true } } } } },
  });
  if (!question || !(await canOpenFacultyYear(userId, question.exam.module.facultyYearId))) return { ok: false, reason: "not-found" };
  const createdAt = input.createdAt > new Date() ? new Date() : input.createdAt;
  await prisma.favorite.upsert({
    where: { userId_questionId: { userId, questionId: input.questionId } },
    create: { userId, questionId: input.questionId, createdAt },
    update: {},
  });
  return { ok: true };
}

/**
 * A favorite opened inline. Same rule as the player and the discussion page: the session where
 * the student was corrected on it gives the correction; otherwise the latest open session that
 * holds it shows the question as it stands there (no correction before answering).
 */
export async function getFavoriteDetail(
  userId: string,
  facultyId: string,
  questionId: string,
): Promise<{ ok: true; detail: FavoriteDetail } | { ok: false; reason: "not-found" }> {
  const [yearIds, favorite, comments] = await Promise.all([
    getAccessibleFacultyYearIds(userId, facultyId),
    prisma.favorite.findFirst({
      where: { userId, questionId, question: { status: "PUBLISHED", deletedAt: null, exam: { module: { facultyYear: { facultyId } } } } },
      select: { questionId: true },
    }),
    commentsEnabledFor(userId),
  ]);
  if (!favorite || yearIds.length === 0) return { ok: false, reason: "not-found" };

  const latest = { orderBy: { session: { updatedAt: "desc" as const } }, select: { sessionId: true, position: true } };
  const corrected = await prisma.sessionQuestion.findFirst({ where: correctedWhere(userId, questionId, yearIds), ...latest });
  const found =
    corrected ??
    (await prisma.sessionQuestion.findFirst({ where: { questionId, session: { userId, facultyYearId: { in: yearIds } } }, ...latest }));
  if (!found) return { ok: true, detail: { status: "no-session" } };

  const owned = await loadOwnedSession(userId, found.sessionId);
  if (!owned || owned.locked) return { ok: true, detail: { status: "no-session" } };
  const loaded = await loadSessionQuestion(userId, owned.session, found.position);
  if (!loaded) return { ok: true, detail: { status: "no-session" } };

  const { session } = owned;
  const slug = session.facultyYear.faculty.slug;
  const isCorrected = loaded.question.correction !== null;
  return {
    ok: true,
    detail: {
      status: "ok",
      corrected: isCorrected,
      question: loaded.question,
      total: loaded.total,
      caseInfo: loaded.caseInfo,
      sessionHref: facultyPath(slug, `/sessions/${session.id}?q=${found.position}`),
      sessionName: session.name,
      discussionHref: isCorrected && comments ? discussionPath(slug, questionId) : null,
    },
  };
}

/**
 * "Réviser mes favoris": a Practice session from the year's favorites (module and type filters
 * applied), through the QCM builder's own creation (Favoris pool, cases whole, count first).
 */
export async function createFavoritesSession(
  userId: string,
  input: { yearId: string; moduleIds: string[]; types: QuestionKind[] },
  now = new Date(),
): Promise<CreateOutcome> {
  if (!(await canOpenFacultyYear(userId, input.yearId))) return { ok: false, reason: "year" };
  // Modules outside the year match nothing (the year condition stays)
  const exam: Prisma.ExamWhereInput = { module: { facultyYearId: input.yearId } };
  if (input.moduleIds.length > 0) exam.moduleId = { in: input.moduleIds };
  const courses = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null, favorites: { some: { userId } }, exam },
    distinct: ["courseId"],
    select: { courseId: true },
    take: MAX_SESSION_COURSES,
  });
  if (courses.length === 0) return { ok: false, reason: "empty" };
  return createQcmSession(userId, {
    filters: {
      yearId: input.yearId,
      courseIds: courses.map((c) => c.courseId),
      pool: "FAVORITES",
      types: input.types,
      yearFrom: null,
      yearTo: null,
      sourceKinds: [],
    },
    name: favoritesSessionName(now),
    limit: null,
    timing: "PRACTICE",
    timeLimitMinutes: null,
    shuffle: false,
  });
}
