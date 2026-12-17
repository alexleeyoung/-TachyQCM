import "server-only";

import { cache } from "react";

import { newExamsBanner, type NewExamCandidate, type NewExamsBanner } from "@/lib/faculty/new-exams";
import { visitOf, visitSubscriptions } from "@/lib/faculty/visits";
import { prisma } from "@/lib/prisma";
import { publicObjectUrl } from "@/lib/profile/identity";
import { countTypes, type TypeGroup } from "@/lib/question-types";
import { computeStreakFromDays, longestStreak } from "@/lib/streak";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { commentsEnabledFor } from "@/server/comments";
import { getVisitableFaculties } from "@/server/visits";
import { unreadCount } from "@/server/notifications";
import { pendingActivationCount } from "@/server/subscription-notifications";
import { getStaffCounts, staffBadge } from "@/server/staff";
import { getTrialView } from "@/server/trial";
import type {
  ContinueSession,
  DashboardStats,
  ShellData,
  ShellSubscription,
  WeakCourse,
} from "@/types/dashboard";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CONTINUE_SESSIONS = 4;
const MAX_WEAK_COURSES = 5;
const MIN_ANSWERS_FOR_WEAK = 10;
const STREAK_WINDOW_DAYS = 365;

// ------------------------------------------------------------
// Shell: user, accessible years, subscriptions (one faculty)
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
      via: "direct" as const,
      fromLabel: null,
      fromFacultySlug: null,
      fromLevelSlug: null,
    }))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}

/**
 * Everything the sidebar, top bar and user menu need for one faculty (cached per request).
 * Years are that faculty's years (`id` = FacultyYear id).
 * Null when the account no longer exists (a deleted account's token: pages call `accountGone()`).
 */
export const getShellData = cache(
  async (userId: string, facultyId: string): Promise<ShellData | null> => {
  const now = new Date();
  // Started together; only the year rows and staff counts wait for what they need
  const userPromise = prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, image: true, avatarKey: true, showGooglePhoto: true, role: true, emailVerified: true },
  });
  const yearIdsPromise = getAccessibleFacultyYearIds(userId, facultyId);
  const commentsPromise = commentsEnabledFor(userId);
  const [user, yearRows, subscriptions, staffCounts, commentsEnabled, unread, visits, activations, trial] = await Promise.all([
    userPromise,
    yearIdsPromise.then((yearIds) =>
      prisma.facultyYear.findMany({
        where: { id: { in: yearIds } },
        orderBy: { studyYear: { sortOrder: "asc" } },
        select: { id: true, studyYear: { select: { slug: true, name: true } } },
      }),
    ),
    getActiveSubscriptions(userId, facultyId, now),
    userPromise.then((u) => (u ? getStaffCounts(userId, u.role) : null)),
    commentsPromise,
    // P8: the bell shows to every student (payment notifications), not only with comments
    unreadCount(userId),
    getVisitableFaculties(userId),
    userPromise.then((u) => (u?.role === "USER" ? pendingActivationCount(userId, now) : 0)),
    // Free trial part 2: welcome / running / ended popups and the countdown (students only)
    userPromise.then((u) => (u?.role === "USER" ? getTrialView(userId, facultyId, u.emailVerified !== null, now) : null)),
  ]);
  if (!user || !staffCounts) return null;
  // A visited year carries its source; a direct subscription of the same year wins (listed first)
  const visitYears = visitSubscriptions(visits, facultyId, now);
  const visitFrom = new Map(visitOf(visits, facultyId)?.levels.filter((l) => l.via === "visit").map((l) => [l.facultyYearId, l.fromFacultyName]) ?? []);

  const name = user.name ?? user.email.split("@")[0];
  return {
    user: {
      id: userId,
      name,
      firstName: name.split(" ")[0],
      email: user.email,
      // Part 6: the same picture as on the user's comments
      image: user.avatarKey ? (publicObjectUrl(user.avatarKey, process.env.NEXT_PUBLIC_R2_PUBLIC_URL) ?? null) : user.showGooglePhoto ? user.image : null,
      role: user.role,
      emailVerified: user.emailVerified !== null,
      staffBadge: staffBadge(staffCounts),
      commentsEnabled,
      unreadNotifications: unread,
      pendingActivations: activations,
    },
    years: yearRows.map((y) => ({ id: y.id, slug: y.studyYear.slug, name: y.studyYear.name, visitFrom: visitFrom.get(y.id) ?? null })),
    subscriptions: [...subscriptions, ...visitYears],
    visits,
    trial,
  };
  },
);

// ------------------------------------------------------------
// Dashboard sections
// ------------------------------------------------------------

interface ContinueRow extends Omit<TypeGroup, "questionType"> {
  /** Null only for a session without questions (LEFT JOIN). */
  questionType: TypeGroup["questionType"] | null;
  id: string;
  name: string;
  mode: ContinueSession["mode"];
  facultyYearId: string;
  questionsCount: number;
  updatedAt: Date;
  answered: number;
}

/**
 * Unfinished sessions of the selected year, plus locked unfinished sessions of this
 * faculty's years that are no longer accessible. ONE query, whatever the session size:
 * the latest sessions, each with its answered count and question-type groups.
 */
export async function getContinueSessions(
  userId: string,
  facultyId: string,
  yearId: string | null,
  accessibleYearIds: string[],
): Promise<ContinueSession[]> {
  const rows = await prisma.$queryRaw<ContinueRow[]>`
    WITH s AS (
      SELECT ss.id, ss.name, ss.mode, ss.faculty_year_id, ss.questions_count, ss.updated_at
      FROM study_sessions ss
      JOIN faculty_years fy ON fy.id = ss.faculty_year_id AND fy.faculty_id = ${facultyId}
      WHERE ss.user_id = ${userId}
        AND ss.completed_at IS NULL
        AND (ss.faculty_year_id <> ALL(${accessibleYearIds}::text[]) OR ss.faculty_year_id = ${yearId}::text)
      ORDER BY ss.updated_at DESC
      LIMIT ${MAX_CONTINUE_SESSIONS}
    )
    SELECT s.id, s.name, s.mode::text AS "mode", s.faculty_year_id AS "facultyYearId",
           s.questions_count AS "questionsCount", s.updated_at AS "updatedAt",
           q.question_type::text AS "questionType",
           (q.clinical_case_id IS NOT NULL) AS "inClinicalCase",
           COUNT(sq.question_id)::int AS "count",
           COUNT(sq.answered_at)::int AS "answered"
    FROM s
    LEFT JOIN session_questions sq ON sq.session_id = s.id
    LEFT JOIN questions q ON q.id = sq.question_id
    GROUP BY s.id, s.name, s.mode, s.faculty_year_id, s.questions_count, s.updated_at, 7, 8
    ORDER BY s.updated_at DESC, s.id`;

  // Rows come grouped by session, newest session first (Map keeps that order)
  const sessions = new Map<string, { row: ContinueRow; answered: number; groups: TypeGroup[] }>();
  for (const row of rows) {
    const entry = sessions.get(row.id) ?? { row, answered: 0, groups: [] };
    entry.answered += row.answered;
    if (row.questionType) {
      entry.groups.push({ questionType: row.questionType, inClinicalCase: row.inClinicalCase, count: row.count });
    }
    sessions.set(row.id, entry);
  }

  return [...sessions.values()].map(({ row, answered, groups }) => ({
    id: row.id,
    name: row.name,
    mode: row.mode,
    questionsCount: row.questionsCount,
    answeredCount: answered,
    updatedAt: row.updatedAt.toISOString(),
    isLocked: !accessibleYearIds.includes(row.facultyYearId),
    typeCounts: countTypes(groups),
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

/** Days in a row with an answer, every year and faculty (Algiers days). */
export async function getStreakDays(userId: string, now = new Date()): Promise<number> {
  const days = await getAnswerDays(userId, new Date(now.getTime() - STREAK_WINDOW_DAYS * DAY_MS));
  return computeStreakFromDays(days, now);
}

/** The global streak and the longest one over the last 365 days, from one query (statistics page). */
export async function getStreakRecord(userId: string, now = new Date()): Promise<{ current: number; record: number }> {
  const days = await getAnswerDays(userId, new Date(now.getTime() - STREAK_WINDOW_DAYS * DAY_MS));
  return { current: computeStreakFromDays(days, now), record: longestStreak(days) };
}

/** Stats of the selected year; the streak covers every year. */
export async function getDashboardStats(userId: string, yearId: string): Promise<DashboardStats> {
  const now = new Date();
  const [totals, completedSessions, streakDays] = await Promise.all([
    prisma.userCourseStat.aggregate({
      where: { userId, course: { module: { facultyYearId: yearId } } },
      _sum: { answeredCount: true, correctCount: true },
    }),
    prisma.studySession.count({ where: { userId, facultyYearId: yearId, completedAt: { not: null } } }),
    getStreakDays(userId, now),
  ]);

  const answered = totals._sum.answeredCount ?? 0;
  const correct = totals._sum.correctCount ?? 0;
  return {
    answeredCount: answered,
    successRate: answered > 0 ? Math.round((correct / answered) * 100) : null,
    completedSessions,
    streakDays,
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

// ------------------------------------------------------------
// "Nouveau à <faculté>" banner (I3)
// ------------------------------------------------------------

/**
 * Exams published in this faculty since the student's last visit, among the years they
 * can open (rules in src/lib/faculty/new-exams.ts). Also returns the visit date, so the
 * page decides whether to move it forward after rendering.
 */
export async function getNewExamsSince(
  userId: string,
  facultyId: string,
  accessibleYearIds: string[],
): Promise<{ banner: NewExamsBanner | null; lastSeenAt: Date | null }> {
  const visit = await prisma.facultyVisit.findUnique({
    where: { userId_facultyId: { userId, facultyId } },
    select: { lastSeenAt: true },
  });
  const lastSeenAt = visit?.lastSeenAt ?? null;
  if (!lastSeenAt || accessibleYearIds.length === 0) return { banner: null, lastSeenAt };

  const exams = await prisma.exam.findMany({
    where: { publishedAt: { gt: lastSeenAt }, module: { facultyYearId: { in: accessibleYearIds } } },
    orderBy: { publishedAt: "desc" },
    take: 100,
    select: {
      examYear: true,
      period: true,
      publishedAt: true,
      module: { select: { name: true, facultyYearId: true, facultyYear: { select: { studyYear: { select: { slug: true } } } } } },
    },
  });
  const candidates: NewExamCandidate[] = exams.map((e) => ({
    facultyYearId: e.module.facultyYearId,
    yearSlug: e.module.facultyYear.studyYear.slug,
    moduleName: e.module.name,
    examYear: e.examYear,
    period: e.period,
    publishedAt: e.publishedAt!,
  }));
  return { banner: newExamsBanner(candidates, accessibleYearIds, lastSeenAt), lastSeenAt };
}

/** Moves the student's visit of this faculty to now (closing the banner, "Voir", or the hourly touch). */
export async function touchFacultyVisit(userId: string, facultyId: string, now = new Date()): Promise<void> {
  await prisma.facultyVisit.upsert({
    where: { userId_facultyId: { userId, facultyId } },
    create: { userId, facultyId, lastSeenAt: now },
    update: { lastSeenAt: now },
  });
}
