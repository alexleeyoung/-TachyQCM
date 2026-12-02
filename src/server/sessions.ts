import "server-only";

import { prisma } from "@/lib/prisma";
import { drawSessionQuestions } from "@/lib/sessions/draw";
import type { QuestionFilters, QuestionGroup, SourceKind } from "@/lib/sessions/filters";
import { MASTERY_MIN_ANSWERS, hotCourseIds, type CourseExamCount } from "@/lib/sessions/insights";
import { buildSessionName, dedupeName } from "@/lib/sessions/naming";
import type { CreateQcmSessionInput, QuestionFiltersInput } from "@/lib/validations/session";
import { getAccessibleStudyYearIds } from "@/server/access";
import { countSelectedQuestions, listSelectedQuestions, type SelectionCount } from "@/server/session-questions";
import { getYearCourseExamCounts, getYearModules } from "@/server/structure";
import type { ShellModule, ShellYear } from "@/types/dashboard";
import type { BuilderData, BuilderModule, BuilderSetup } from "@/types/session";

type LoadModules = (yearId: string) => Promise<ShellModule[]>;
type LoadExamCounts = (yearId: string) => Promise<CourseExamCount[]>;

// ------------------------------------------------------------
// Page data
// ------------------------------------------------------------

/**
 * Published questions of the year grouped by course × kind × exam year ×
 * source kind × the student's state (seen, latest answer wrong, favorite).
 * The client computes every facet count from these groups without a request.
 */
async function getQuestionGroups(userId: string, yearId: string): Promise<QuestionGroup[]> {
  return prisma.$queryRaw<QuestionGroup[]>`
    WITH latest AS (
      SELECT DISTINCT ON (sq.question_id) sq.question_id, sq.is_correct
      FROM session_questions sq
      JOIN study_sessions s ON s.id = sq.session_id
      WHERE s.user_id = ${userId} AND sq.answered_at IS NOT NULL
      ORDER BY sq.question_id, sq.answered_at DESC
    )
    SELECT q.course_id AS "courseId",
           CASE WHEN q.clinical_case_id IS NOT NULL THEN 'CAS_CLINIQUE' ELSE q.question_type::text END AS "kind",
           e.exam_year AS "examYear",
           src.kind::text AS "sourceKind",
           (l.question_id IS NOT NULL) AS "seen",
           COALESCE(l.is_correct = false, false) AS "wrong",
           (f.question_id IS NOT NULL) AS "favorite",
           COUNT(*)::int AS "count"
    FROM questions q
    JOIN courses c ON c.id = q.course_id
    JOIN modules m ON m.id = c.module_id
    JOIN exams e ON e.id = q.exam_id
    JOIN sources src ON src.id = e.source_id
    LEFT JOIN latest l ON l.question_id = q.id
    LEFT JOIN favorites f ON f.question_id = q.id AND f.user_id = ${userId}
    WHERE m.study_year_id = ${yearId} AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
    GROUP BY 1, 2, 3, 4, 5, 6, 7`;
}

async function getCourseMastery(userId: string, yearId: string) {
  const stats = await prisma.userCourseStat.findMany({
    where: { userId, answeredCount: { gte: MASTERY_MIN_ANSWERS }, course: { module: { studyYearId: yearId } } },
    select: { courseId: true, answeredCount: true, correctCount: true },
  });
  return new Map(
    stats.map((s) => [s.courseId, { answered: s.answeredCount, rate: Math.round((s.correctCount / s.answeredCount) * 100) }]),
  );
}

/** Setup of the student's latest BY_QCM session of the year. */
async function getLastSetup(userId: string, yearId: string): Promise<BuilderSetup | null> {
  const last = await prisma.studySession.findFirst({
    where: { userId, studyYearId: yearId, mode: "BY_QCM" },
    orderBy: { createdAt: "desc" },
    select: {
      typeFilters: true,
      examYearFrom: true,
      examYearTo: true,
      shuffle: true,
      timing: true,
      timeLimitMinutes: true,
      courses: { select: { courseId: true } },
      sources: { select: { source: { select: { kind: true } } } },
    },
  });
  if (!last || last.courses.length === 0) return null;
  return {
    courseIds: last.courses.map((c) => c.courseId),
    types: last.typeFilters,
    yearFrom: last.examYearFrom,
    yearTo: last.examYearTo,
    sourceKinds: [...new Set(last.sources.map((s) => s.source.kind))],
    shuffle: last.shuffle,
    timing: last.timing,
    timeLimitMinutes: last.timeLimitMinutes,
  };
}

/** Everything the "Session par QCM" builder needs for one accessible year. */
export async function getBuilderData(
  userId: string,
  year: ShellYear,
  loadModules: LoadModules = getYearModules,
  loadExamCounts: LoadExamCounts = getYearCourseExamCounts,
): Promise<BuilderData> {
  const [modules, examCounts, groups, mastery, lastSetup] = await Promise.all([
    loadModules(year.id),
    loadExamCounts(year.id),
    getQuestionGroups(userId, year.id),
    getCourseMastery(userId, year.id),
    getLastSetup(userId, year.id),
  ]);
  const hot = hotCourseIds(examCounts);

  const builderModules: BuilderModule[] = modules.map((m) => ({
    id: m.id,
    name: m.name,
    questionsCount: m.courses.reduce((n, c) => n + c.questionsCount, 0),
    courses: m.courses.map((c) => ({ ...c, hot: hot.has(c.id), mastery: mastery.get(c.id) ?? null })),
  }));

  return { year: { id: year.id, slug: year.slug, name: year.name }, modules: builderModules, groups, lastSetup };
}

// ------------------------------------------------------------
// Checks shared by preview and creation
// ------------------------------------------------------------

export type FilterCheck = { ok: true; filters: QuestionFilters } | { ok: false; reason: "year" | "courses" };

/** Never trust ids from the client: the year must be accessible and every course must belong to it. */
async function checkFilters(userId: string, input: QuestionFiltersInput): Promise<FilterCheck> {
  const accessible = await getAccessibleStudyYearIds(userId);
  if (!accessible.includes(input.yearId)) return { ok: false, reason: "year" };

  const found = await prisma.course.count({
    where: { id: { in: input.courseIds }, module: { studyYearId: input.yearId } },
  });
  if (found !== input.courseIds.length) return { ok: false, reason: "courses" };

  const { courseIds, pool, types, yearFrom, yearTo, sourceKinds } = input;
  return { ok: true, filters: { courseIds, pool, types, yearFrom, yearTo, sourceKinds } };
}

export type PreviewOutcome = { ok: true; count: SelectionCount } | { ok: false; reason: "year" | "courses" };

/** Live counter: exact number of questions (clinical cases complete) and their kinds. */
export async function previewQcmSession(userId: string, input: QuestionFiltersInput): Promise<PreviewOutcome> {
  const check = await checkFilters(userId, input);
  if (!check.ok) return check;
  return { ok: true, count: await countSelectedQuestions(userId, check.filters) };
}

// ------------------------------------------------------------
// Creation
// ------------------------------------------------------------

export type CreateOutcome = { ok: true; sessionId: string } | { ok: false; reason: "year" | "courses" | "empty" };

async function sessionName(userId: string, input: CreateQcmSessionInput, filters: QuestionFilters): Promise<string> {
  let base = input.name;
  if (!base) {
    const modules = await getYearModules(input.filters.yearId);
    base = buildSessionName(modules, filters);
  }
  const existing = await prisma.studySession.findMany({
    where: { userId, name: { startsWith: base.replace(/…$/, "") } },
    select: { name: true },
  });
  return dedupeName(base, existing.map((s) => s.name));
}

async function sourceIdsOf(kinds: SourceKind[]): Promise<string[]> {
  if (kinds.length === 0) return [];
  const sources = await prisma.source.findMany({ where: { kind: { in: kinds } }, select: { id: true } });
  return sources.map((s) => s.id);
}

/**
 * Business Rule 4: checks, count first (0 → nothing created), then the session,
 * its filters and every SessionQuestion in one transaction.
 */
export async function createQcmSession(userId: string, input: CreateQcmSessionInput): Promise<CreateOutcome> {
  const check = await checkFilters(userId, input.filters);
  if (!check.ok) return check;
  const { filters } = check;

  const [name, sourceIds] = await Promise.all([sessionName(userId, input, filters), sourceIdsOf(filters.sourceKinds)]);

  return prisma.$transaction(
    async (tx): Promise<CreateOutcome> => {
      const candidates = await listSelectedQuestions(tx, userId, filters);
      if (candidates.length === 0) return { ok: false, reason: "empty" };

      const questionIds = drawSessionQuestions(candidates, {
        limit: input.limit ?? candidates.length,
        shuffle: input.shuffle,
      });

      const session = await tx.studySession.create({
        data: {
          userId,
          studyYearId: input.filters.yearId,
          name,
          mode: "BY_QCM",
          timing: input.timing,
          timeLimitMinutes: input.timing === "EXAM" ? input.timeLimitMinutes : null,
          examYearFrom: filters.yearFrom,
          examYearTo: filters.yearTo,
          typeFilters: filters.types,
          shuffle: input.shuffle,
          questionsCount: questionIds.length,
          courses: { createMany: { data: filters.courseIds.map((courseId) => ({ courseId })) } },
          sources: { createMany: { data: sourceIds.map((sourceId) => ({ sourceId })) } },
        },
        select: { id: true },
      });
      await tx.sessionQuestion.createMany({
        data: questionIds.map((questionId, i) => ({ sessionId: session.id, questionId, position: i + 1 })),
      });
      return { ok: true, sessionId: session.id };
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

// ------------------------------------------------------------
// Temporary session page (until the player exists)
// ------------------------------------------------------------

export async function getSessionSummary(userId: string, sessionId: string) {
  return prisma.studySession.findFirst({
    where: { id: sessionId, userId },
    select: {
      id: true,
      name: true,
      mode: true,
      timing: true,
      timeLimitMinutes: true,
      shuffle: true,
      questionsCount: true,
      createdAt: true,
      studyYear: { select: { name: true, slug: true } },
    },
  });
}
