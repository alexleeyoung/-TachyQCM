import "server-only";

import { algiersDayStart } from "@/lib/admin/question-bank";
import { prisma } from "@/lib/prisma";
import {
  activityFirstDay,
  mergeCoverage,
  rateOf,
  shapeActivity,
  shapeModuleStats,
  type ActivityRow,
  type CourseCounts,
  type CourseCoverage,
} from "@/lib/statistics";
import { getStreakRecord } from "@/server/dashboard";
import { latestAnswerWrong, PUBLISHED, seenByUser } from "@/server/session-questions";
import { getYearModules } from "@/server/structure";
import type { ShellModule } from "@/types/dashboard";
import type { Activity, ModuleStatistics, StatisticsSummary } from "@/types/statistics";

// `yearId` is a FacultyYear the caller already checked as accessible (resolveYear on the shell).

export interface StatisticsData {
  summary: StatisticsSummary;
  modules: ModuleStatistics;
  activity: Activity;
}

/**
 * Everything the statistics page shows for one year, in 6 parallel queries whatever the
 * number of courses: the year structure (cached, shared by every user), the student's course
 * counters, the session counts, the global answer days (streak and record), the bank coverage
 * and the daily activity. Scripts pass `loadYearModules` (`getYearModules` only works inside Next).
 */
export async function getStatistics(
  userId: string,
  yearId: string,
  loadModules: (yearId: string) => Promise<ShellModule[]> = getYearModules,
  now = new Date(),
): Promise<StatisticsData> {
  const [structure, counters, sessions, streak, coverage, activityRows] = await Promise.all([
    loadModules(yearId),
    prisma.userCourseStat.findMany({
      where: { userId, course: { module: { facultyYearId: yearId } } },
      select: { courseId: true, answeredCount: true, correctCount: true },
    }),
    countSessions(userId, yearId),
    getStreakRecord(userId, now),
    getCoverageStats(userId, yearId),
    getActivityRows(userId, yearId, now),
  ]);
  const streakDays = streak.current;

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
    activity: shapeActivity(activityRows, now, streak),
  };
}

/**
 * Graded answers of the year per Algiers day over the last 30 days (today included), with the
 * recorded time. answered_at is stored as UTC without a time zone; a QROC waiting for its
 * self-assessment (is_correct NULL) isn't graded yet, and exam answers only get answered_at at the end.
 */
export async function getActivityRows(userId: string, yearId: string, now = new Date()): Promise<ActivityRow[]> {
  const since = algiersDayStart(activityFirstDay(now));
  return prisma.$queryRaw<ActivityRow[]>`
    SELECT to_char(sq.answered_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Algiers', 'YYYY-MM-DD') AS "day",
           COUNT(*)::int AS "answered",
           COUNT(*) FILTER (WHERE sq.is_correct)::int AS "correct",
           COALESCE(SUM(sq.time_spent_sec), 0)::int AS "timeSum",
           COUNT(sq.time_spent_sec)::int AS "timeCount"
    FROM session_questions sq
    JOIN study_sessions s ON s.id = sq.session_id
    WHERE s.user_id = ${userId} AND s.faculty_year_id = ${yearId}
      AND sq.answered_at >= ${since} AND sq.is_correct IS NOT NULL
    GROUP BY 1`;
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
