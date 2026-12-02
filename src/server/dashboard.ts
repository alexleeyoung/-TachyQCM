import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/prisma";
import { countTypes } from "@/lib/question-types";
import { computeStreak } from "@/lib/streak";
import { getAccessibleStudyYearIds } from "@/server/access";
import type {
  ContinueSession,
  DashboardStats,
  ShellData,
  ShellModule,
  ShellSubscription,
  WeakCourse,
} from "@/types/dashboard";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CONTINUE_SESSIONS = 4;
const MAX_WEAK_COURSES = 5;
const MIN_ANSWERS_FOR_WEAK = 10;
const STREAK_WINDOW_DAYS = 365;

// ------------------------------------------------------------
// Shell: user, accessible years, subscriptions, modules
// ------------------------------------------------------------

async function getActiveSubscriptions(userId: string, now: Date): Promise<ShellSubscription[]> {
  const rows = await prisma.subscription.findMany({
    where: { userId, expiresAt: { gt: now } },
    orderBy: { expiresAt: "desc" },
    select: {
      id: true,
      studyYearId: true,
      expiresAt: true,
      studyYear: { select: { name: true, unlocksAllYears: true } },
    },
  });
  // Several subscriptions for the same year: keep the one that expires last
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    if (!latest.has(r.studyYearId)) latest.set(r.studyYearId, r);
  }

  return [...latest.values()]
    .map((r) => ({
      id: r.id,
      studyYearId: r.studyYearId,
      unlocksAllYears: r.studyYear.unlocksAllYears,
      yearName: r.studyYear.name,
      expiresAt: r.expiresAt.toISOString(),
      daysLeft: Math.ceil((r.expiresAt.getTime() - now.getTime()) / DAY_MS),
    }))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}

async function getModules(yearIds: string[]): Promise<ShellModule[]> {
  const modules = await prisma.module.findMany({
    where: { studyYearId: { in: yearIds } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      studyYearId: true,
      name: true,
      courses: {
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          _count: { select: { questions: { where: { status: "PUBLISHED", deletedAt: null } } } },
        },
      },
    },
  });
  return modules.map((m) => ({
    ...m,
    courses: m.courses.map((c) => ({ id: c.id, name: c.name, questionsCount: c._count.questions })),
  }));
}

/** Everything the sidebar, top bar and user menu need (cached per request). */
export const getShellData = cache(async (userId: string): Promise<ShellData> => {
  const now = new Date();
  const [user, yearIds] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, image: true } }),
    getAccessibleStudyYearIds(userId),
  ]);
  const [years, subscriptions, modules] = await Promise.all([
    prisma.studyYear.findMany({
      where: { id: { in: yearIds } },
      orderBy: { sortOrder: "asc" },
      select: { id: true, slug: true, name: true },
    }),
    getActiveSubscriptions(userId, now),
    getModules(yearIds),
  ]);

  const name = user.name ?? user.email.split("@")[0];
  return {
    user: { name, firstName: name.split(" ")[0], email: user.email, image: user.image },
    years,
    subscriptions,
    modules,
  };
});

// ------------------------------------------------------------
// Dashboard sections
// ------------------------------------------------------------

/**
 * Unfinished sessions of the selected year, plus locked unfinished sessions of
 * years that are no longer accessible. One query, whatever the session count.
 */
export async function getContinueSessions(
  userId: string,
  yearId: string | null,
  accessibleYearIds: string[],
): Promise<ContinueSession[]> {
  const yearFilter = [{ studyYearId: { notIn: accessibleYearIds } }, ...(yearId ? [{ studyYearId: yearId }] : [])];
  const sessions = await prisma.studySession.findMany({
    where: { userId, completedAt: null, OR: yearFilter },
    orderBy: { updatedAt: "desc" },
    take: MAX_CONTINUE_SESSIONS,
    select: {
      id: true,
      name: true,
      mode: true,
      studyYearId: true,
      questionsCount: true,
      updatedAt: true,
      _count: { select: { questions: { where: { answeredAt: { not: null } } } } },
      questions: { select: { question: { select: { questionType: true, clinicalCaseId: true } } } },
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    name: s.name,
    mode: s.mode,
    questionsCount: s.questionsCount,
    answeredCount: s._count.questions,
    updatedAt: s.updatedAt.toISOString(),
    isLocked: !accessibleYearIds.includes(s.studyYearId),
    typeCounts: countTypes(s.questions.map((q) => q.question)),
  }));
}

/** Stats of the selected year; the streak covers every year. */
export async function getDashboardStats(userId: string, yearId: string): Promise<DashboardStats> {
  const now = new Date();
  const [totals, completedSessions, answers] = await Promise.all([
    prisma.userCourseStat.aggregate({
      where: { userId, course: { module: { studyYearId: yearId } } },
      _sum: { answeredCount: true, correctCount: true },
    }),
    prisma.studySession.count({ where: { userId, studyYearId: yearId, completedAt: { not: null } } }),
    prisma.sessionQuestion.findMany({
      where: { session: { userId }, answeredAt: { gte: new Date(now.getTime() - STREAK_WINDOW_DAYS * DAY_MS) } },
      select: { answeredAt: true },
    }),
  ]);

  const answered = totals._sum.answeredCount ?? 0;
  const correct = totals._sum.correctCount ?? 0;
  return {
    answeredCount: answered,
    successRate: answered > 0 ? Math.round((correct / answered) * 100) : null,
    completedSessions,
    streakDays: computeStreak(answers.flatMap((a) => (a.answeredAt ? [a.answeredAt] : [])), now),
  };
}

/** Lowest success rates of the selected year (courses with ≥ 10 answers). */
export async function getWeakestCourses(userId: string, yearId: string): Promise<WeakCourse[]> {
  const stats = await prisma.userCourseStat.findMany({
    where: { userId, answeredCount: { gte: MIN_ANSWERS_FOR_WEAK }, course: { module: { studyYearId: yearId } } },
    select: {
      answeredCount: true,
      correctCount: true,
      course: { select: { id: true, name: true, module: { select: { name: true } } } },
    },
  });

  return stats
    .map((s) => ({
      courseId: s.course.id,
      courseName: s.course.name,
      moduleName: s.course.module.name,
      successRate: Math.round((s.correctCount / s.answeredCount) * 100),
    }))
    .sort((a, b) => a.successRate - b.successRate)
    .slice(0, MAX_WEAK_COURSES);
}
