import "server-only";

import { cache } from "react";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { countTypes, type TypeGroup } from "@/lib/question-types";
import { computeStreakFromDays } from "@/lib/streak";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { getStaffCounts, staffBadge } from "@/server/staff";
import { getYearModules } from "@/server/structure";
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
// Shell: user, accessible years, subscriptions, modules (one faculty)
// ------------------------------------------------------------

async function getActiveSubscriptions(userId: string, facultyId: string, now: Date): Promise<ShellSubscription[]> {
  const rows = await prisma.subscription.findMany({
    where: { userId, expiresAt: { gt: now }, facultyYear: { facultyId } },
    orderBy: { expiresAt: "desc" },
    select: {
      id: true,
      facultyYearId: true,
      expiresAt: true,
      facultyYear: { select: { studyYear: { select: { name: true, unlocksAllYears: true } } } },
    },
  });
  // Several subscriptions for the same year: keep the one that expires last
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    if (!latest.has(r.facultyYearId)) latest.set(r.facultyYearId, r);
  }

  return [...latest.values()]
    .map((r) => ({
      id: r.id,
      facultyYearId: r.facultyYearId,
      unlocksAllYears: r.facultyYear.studyYear.unlocksAllYears,
      yearName: r.facultyYear.studyYear.name,
      expiresAt: r.expiresAt.toISOString(),
      daysLeft: Math.ceil((r.expiresAt.getTime() - now.getTime()) / DAY_MS),
    }))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}

type LoadYearModules = (yearId: string) => Promise<ShellModule[]>;

async function getModules(yearIds: string[], loadModules: LoadYearModules): Promise<ShellModule[]> {
  const perYear = await Promise.all(yearIds.map((id) => loadModules(id)));
  return perYear.flat();
}

/**
 * Everything the sidebar, top bar and user menu need for one faculty (cached per request).
 * Years are that faculty's years (`id` = FacultyYear id). The year structure comes from
 * the shared `use cache` entry; scripts running outside Next pass `loadYearModules` instead.
 */
export const getShellData = cache(
  async (userId: string, facultyId: string, loadModules: LoadYearModules = getYearModules): Promise<ShellData> => {
  const now = new Date();
  const [user, yearIds] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, email: true, image: true, role: true, emailVerified: true },
    }),
    getAccessibleFacultyYearIds(userId, facultyId),
  ]);
  const [yearRows, subscriptions, modules, staffCounts] = await Promise.all([
    prisma.facultyYear.findMany({
      where: { id: { in: yearIds } },
      orderBy: { studyYear: { sortOrder: "asc" } },
      select: { id: true, studyYear: { select: { slug: true, name: true } } },
    }),
    getActiveSubscriptions(userId, facultyId, now),
    getModules(yearIds, loadModules),
    getStaffCounts(userId, user.role),
  ]);

  const name = user.name ?? user.email.split("@")[0];
  return {
    user: {
      id: userId,
      name,
      firstName: name.split(" ")[0],
      email: user.email,
      image: user.image,
      role: user.role,
      emailVerified: user.emailVerified !== null,
      staffBadge: staffBadge(staffCounts),
    },
    years: yearRows.map((y) => ({ id: y.id, slug: y.studyYear.slug, name: y.studyYear.name })),
    subscriptions,
    modules,
  };
  },
);

// ------------------------------------------------------------
// Dashboard sections
// ------------------------------------------------------------

interface SessionTypeGroup extends TypeGroup {
  sessionId: string;
}

/** Question-type counts of the given sessions, grouped in the database. */
async function getSessionTypeGroups(sessionIds: string[]): Promise<Map<string, TypeGroup[]>> {
  const groups = new Map<string, TypeGroup[]>();
  if (sessionIds.length === 0) return groups;

  const rows = await prisma.$queryRaw<SessionTypeGroup[]>`
    SELECT sq.session_id AS "sessionId",
           q.question_type::text AS "questionType",
           (q.clinical_case_id IS NOT NULL) AS "inClinicalCase",
           COUNT(*)::int AS "count"
    FROM session_questions sq
    JOIN questions q ON q.id = sq.question_id
    WHERE sq.session_id IN (${Prisma.join(sessionIds)})
    GROUP BY 1, 2, 3`;
  for (const { sessionId, ...group } of rows) {
    groups.set(sessionId, [...(groups.get(sessionId) ?? []), group]);
  }
  return groups;
}

/**
 * Unfinished sessions of the selected year, plus locked unfinished sessions of this
 * faculty's years that are no longer accessible. Two queries, whatever the session size.
 */
export async function getContinueSessions(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
): Promise<ContinueSession[]> {
  const yearFilter = [{ facultyYearId: { notIn: accessibleYearIds } }, ...(yearId ? [{ facultyYearId: yearId }] : [])];
  const sessions = await prisma.studySession.findMany({
    where: { userId, completedAt: null, facultyYear: { facultyId }, OR: yearFilter },
    orderBy: { updatedAt: "desc" },
    take: MAX_CONTINUE_SESSIONS,
    select: {
      id: true,
      name: true,
      mode: true,
      facultyYearId: true,
      questionsCount: true,
      updatedAt: true,
      _count: { select: { questions: { where: { answeredAt: { not: null } } } } },
    },
  });
  const typeGroups = await getSessionTypeGroups(sessions.map((s) => s.id));

  return sessions.map((s) => ({
    id: s.id,
    name: s.name,
    mode: s.mode,
    questionsCount: s.questionsCount,
    answeredCount: s._count.questions,
    updatedAt: s.updatedAt.toISOString(),
    isLocked: !accessibleYearIds.includes(s.facultyYearId),
    typeCounts: countTypes(typeGroups.get(s.id) ?? []),
  }));
}

/** Algiers calendar days ("YYYY-MM-DD") with at least one answer since `since`: at most one row per day. */
async function getAnswerDays(userId: string, since: Date): Promise<string[]> {
  // answered_at is stored as UTC without a time zone
  const rows = await prisma.$queryRaw<{ day: string }[]>`
    SELECT DISTINCT to_char(sq.answered_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Algiers', 'YYYY-MM-DD') AS "day"
    FROM session_questions sq
    JOIN study_sessions s ON s.id = sq.session_id
    WHERE s.user_id = ${userId} AND sq.answered_at >= ${since}`;
  return rows.map((r) => r.day);
}

/** Stats of the selected year; the streak covers every year. */
export async function getDashboardStats(userId: string, yearId: string): Promise<DashboardStats> {
  const now = new Date();
  const [totals, completedSessions, answerDays] = await Promise.all([
    prisma.userCourseStat.aggregate({
      where: { userId, course: { module: { facultyYearId: yearId } } },
      _sum: { answeredCount: true, correctCount: true },
    }),
    prisma.studySession.count({ where: { userId, facultyYearId: yearId, completedAt: { not: null } } }),
    getAnswerDays(userId, new Date(now.getTime() - STREAK_WINDOW_DAYS * DAY_MS)),
  ]);

  const answered = totals._sum.answeredCount ?? 0;
  const correct = totals._sum.correctCount ?? 0;
  return {
    answeredCount: answered,
    successRate: answered > 0 ? Math.round((correct / answered) * 100) : null,
    completedSessions,
    streakDays: computeStreakFromDays(answerDays, now),
  };
}

/** Lowest success rates of the selected year (courses with ≥ 10 answers). */
export async function getWeakestCourses(userId: string, yearId: string): Promise<WeakCourse[]> {
  const stats = await prisma.userCourseStat.findMany({
    where: { userId, answeredCount: { gte: MIN_ANSWERS_FOR_WEAK }, course: { module: { facultyYearId: yearId } } },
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
