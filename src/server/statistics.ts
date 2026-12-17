import "server-only";

import { prisma } from "@/lib/prisma";
import { mergeCoverage, rateOf, shapeModuleStats, type CourseCounts, type CourseCoverage } from "@/lib/statistics";
import { getStreakDays } from "@/server/dashboard";
import { latestAnswerWrong, PUBLISHED, seenByUser } from "@/server/session-questions";
import { getYearModules } from "@/server/structure";
import type { ShellModule } from "@/types/dashboard";
import type { ModuleStatistics, StatisticsSummary } from "@/types/statistics";

// `yearId` is a FacultyYear the caller already checked as accessible (resolveYear on the shell).

export interface StatisticsData {
  summary: StatisticsSummary;
  modules: ModuleStatistics;
}

/**
 * Everything the statistics page shows for one year, in 5 parallel queries whatever the
 * number of courses: the year structure (cached, shared by every user), the student's course
 * counters, the session counts, the global streak and the bank coverage. Scripts pass `loadYearModules`
 * (`getYearModules` only works inside Next).
 */
export async function getStatistics(
  userId: string,
  yearId: string,
  loadModules: (yearId: string) => Promise<ShellModule[]> = getYearModules,
): Promise<StatisticsData> {
  const now = new Date();
  const [structure, counters, sessions, streakDays, coverage] = await Promise.all([
    loadModules(yearId),
    prisma.userCourseStat.findMany({
      where: { userId, course: { module: { facultyYearId: yearId } } },
      select: { courseId: true, answeredCount: true, correctCount: true },
    }),
    countSessions(userId, yearId),
    getStreakDays(userId, now),
    getCoverageStats(userId, yearId),
  ]);

  const counts: CourseCounts[] = counters.map((c) => ({ courseId: c.courseId, answered: c.answeredCount, correct: c.correctCount }));
  const modules = mergeCoverage(shapeModuleStats(structure, counts), coverage);
  return {
    summary: {
      answered: modules.answered,
      correct: modules.correct,
      rate: rateOf(modules.correct, modules.answered),
      ...sessions,
      streakDays,
      coverage: modules.coverage,
    },
    modules,
  };
}

/**
 * Per course of the year: published questions, those the student answered at least once and
 * those whose latest answer is wrong. Same SQL fragments as the builder's UNSEEN / MISTAKES
 * pools, so "à revoir" here equals what the builder matches (before completing clinical cases).
 */
export async function getCoverageStats(userId: string, yearId: string): Promise<CourseCoverage[]> {
  return prisma.$queryRaw<CourseCoverage[]>`
    SELECT q.course_id AS "courseId",
           COUNT(*)::int AS "total",
           COUNT(*) FILTER (WHERE ${seenByUser(userId)})::int AS "seen",
           COUNT(*) FILTER (WHERE ${latestAnswerWrong(userId)})::int AS "wrong"
    FROM questions q
    JOIN courses c ON c.id = q.course_id
    JOIN modules m ON m.id = c.module_id
    WHERE m.faculty_year_id = ${yearId} AND ${PUBLISHED}
    GROUP BY q.course_id`;
}

/** Finished sessions (the dashboard's count) and started, unfinished ones of the year. */
async function countSessions(userId: string, yearId: string) {
  const [row] = await prisma.$queryRaw<{ completed: number; inProgress: number }[]>`
    SELECT
      COUNT(*) FILTER (WHERE completed_at IS NOT NULL)::int AS "completed",
      COUNT(*) FILTER (WHERE completed_at IS NULL AND started_at IS NOT NULL)::int AS "inProgress"
    FROM study_sessions
    WHERE user_id = ${userId} AND faculty_year_id = ${yearId}`;
  return { completedSessions: row?.completed ?? 0, inProgressSessions: row?.inProgress ?? 0 };
}
