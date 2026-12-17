import "server-only";

import { prisma } from "@/lib/prisma";
import { rateOf, shapeModuleStats, type CourseCounts } from "@/lib/statistics";
import { getStreakDays } from "@/server/dashboard";
import { getYearModules } from "@/server/structure";
import type { ShellModule } from "@/types/dashboard";
import type { ModuleStatistics, StatisticsSummary } from "@/types/statistics";

// `yearId` is a FacultyYear the caller already checked as accessible (resolveYear on the shell).

export interface StatisticsData {
  summary: StatisticsSummary;
  modules: ModuleStatistics;
}

/**
 * Everything the statistics page shows for one year, in 4 parallel queries whatever the
 * number of courses: the year structure (cached, shared by every user), the student's course
 * counters, the session counts and the global streak. Scripts pass `loadYearModules`
 * (`getYearModules` only works inside Next).
 */
export async function getStatistics(
  userId: string,
  yearId: string,
  loadModules: (yearId: string) => Promise<ShellModule[]> = getYearModules,
): Promise<StatisticsData> {
  const now = new Date();
  const [structure, counters, sessions, streakDays] = await Promise.all([
    loadModules(yearId),
    prisma.userCourseStat.findMany({
      where: { userId, course: { module: { facultyYearId: yearId } } },
      select: { courseId: true, answeredCount: true, correctCount: true },
    }),
    countSessions(userId, yearId),
    getStreakDays(userId, now),
  ]);

  const counts: CourseCounts[] = counters.map((c) => ({ courseId: c.courseId, answered: c.answeredCount, correct: c.correctCount }));
  const modules = shapeModuleStats(structure, counts);
  return {
    summary: {
      answered: modules.answered,
      correct: modules.correct,
      rate: rateOf(modules.correct, modules.answered),
      ...sessions,
      streakDays,
    },
    modules,
  };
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
