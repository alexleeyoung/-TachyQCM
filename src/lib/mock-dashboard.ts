// Derives dashboard data from the mock data. Replaced by src/server queries
// once the database exists.
import {
  MOCK_EMPTY_STATE,
  courseStats,
  currentUser,
  dashboardStats,
  modules,
  studySessions,
  studyYears,
  subscriptions,
  type MockStudyYear,
} from "@/lib/mock-data";
import type {
  ActiveSubscription,
  ContinueSession,
  DashboardStats,
  WeakCourse,
} from "@/types/dashboard";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CONTINUE_SESSIONS = 4;
const MAX_WEAK_COURSES = 5;
const MIN_ANSWERS_FOR_WEAK = 10;

// Mock data only: evaluated once when the module loads.
const LOADED_AT = Date.now();

export const ACTIVE_SUBSCRIPTIONS = subscriptions.filter(
  (s) => new Date(s.expiresAt).getTime() > LOADED_AT,
);

export const ACTIVE_YEARS = studyYears.filter((y) =>
  ACTIVE_SUBSCRIPTIONS.some((s) => s.studyYearId === y.id),
);

// Unknown or missing slug falls back to the first active year.
export function resolveYear(slug: string | null | undefined): MockStudyYear | undefined {
  return ACTIVE_YEARS.find((y) => y.slug === slug) ?? ACTIVE_YEARS[0];
}

const SESSIONS = MOCK_EMPTY_STATE ? [] : studySessions;
const COURSE_STATS = MOCK_EMPTY_STATE ? [] : courseStats;

function getContinueSessions(yearId: string | undefined): ContinueSession[] {
  const activeYearIds = new Set(ACTIVE_YEARS.map((y) => y.id));
  return SESSIONS.filter((s) => s.completedAt === null)
    .map((s) => ({ ...s, isLocked: !activeYearIds.has(s.studyYearId) }))
    // The selected year's sessions, plus locked ones (their year can't be selected).
    .filter((s) => s.studyYearId === yearId || s.isLocked)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_CONTINUE_SESSIONS)
    .map((s) => ({
      id: s.id,
      name: s.name,
      mode: s.mode,
      questionsCount: s.questionsCount,
      answeredCount: s.lastPosition,
      updatedAt: s.updatedAt,
      isLocked: s.isLocked,
    }));
}

function getYearCourseStats(yearId: string | undefined) {
  const courseIds = new Set(
    modules.filter((m) => m.studyYearId === yearId).flatMap((m) => m.courses.map((c) => c.id)),
  );
  return COURSE_STATS.filter((s) => courseIds.has(s.courseId));
}

function getStats(yearId: string | undefined): DashboardStats {
  const stats = getYearCourseStats(yearId);
  const answered = stats.reduce((sum, s) => sum + s.answeredCount, 0);
  const correct = stats.reduce((sum, s) => sum + s.correctCount, 0);
  return {
    answeredCount: answered,
    successRate: answered > 0 ? Math.round((correct / answered) * 100) : null,
    completedSessions: SESSIONS.filter((s) => s.studyYearId === yearId && s.completedAt).length,
    streakDays: MOCK_EMPTY_STATE ? 0 : dashboardStats.streakDays,
  };
}

function getWeakestCourses(yearId: string | undefined): WeakCourse[] {
  return getYearCourseStats(yearId)
    .filter((s) => s.answeredCount >= MIN_ANSWERS_FOR_WEAK)
    .map((s) => ({
      courseId: s.courseId,
      courseName: s.courseName,
      moduleName: s.moduleName,
      successRate: Math.round((s.correctCount / s.answeredCount) * 100),
    }))
    .sort((a, b) => a.successRate - b.successRate)
    .slice(0, MAX_WEAK_COURSES);
}

function getActiveSubscriptions(now: number): ActiveSubscription[] {
  return ACTIVE_SUBSCRIPTIONS.map((s) => ({
    id: s.id,
    yearName: studyYears.find((y) => y.id === s.studyYearId)?.name ?? "",
    expiresAt: s.expiresAt,
    daysLeft: Math.ceil((new Date(s.expiresAt).getTime() - now) / DAY_MS),
  })).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}

export function getDashboardData(yearSlug: string | undefined) {
  const now = Date.now();
  const year = resolveYear(yearSlug);
  return {
    now,
    firstName: currentUser.name.split(" ")[0],
    yearName: year?.name ?? null,
    continueSessions: getContinueSessions(year?.id),
    stats: getStats(year?.id),
    weakestCourses: getWeakestCourses(year?.id),
    subscriptions: getActiveSubscriptions(now),
  };
}
