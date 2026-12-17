import "server-only";

import { cacheLife } from "next/cache";

import {
  ACTIVITY_DAYS,
  EXPIRATION_DAYS,
  REVENUE_MONTHS,
  activeStudentWindows,
  coverageOf,
  lastDays,
  lastMonths,
  fillSeries,
  sortBreakdown,
  statWindows,
  type CoverageExamRow,
} from "@/lib/admin/stats";
import { levelShort } from "@/lib/faculty/labels";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { BarItem, BusinessStats, ContentHealthRow, ExpirationRow, FacultyBreakdownRow, StatRange } from "@/types/admin-stats";

// Admin dashboard numbers (admin part 14). Each `load…` is a plain function (the check
// script calls it); each `get…` is its cached twin used by the pages: the numbers may be
// a few minutes old, the "À traiter" cards stay live. One cache entry per range and faculty.
//
// Definitions (spec): a subscriber is a distinct user with a period running now (Résidanat
// and a level of the same faculty count once); revenue is approved receipts at the amount
// paid, by approval date (like the payments page; Chargily payments join when online payment
// lands; codes are never revenue); days and months are Algiers time.

const DAY_MS = 24 * 60 * 60 * 1000;

/** `AND fy.faculty_id = …`, or nothing on the global page. */
function scope(facultyId: string | null) {
  return facultyId ? Prisma.sql`AND fy.faculty_id = ${facultyId}` : Prisma.empty;
}

/** The Algiers day / month of a UTC timestamp column, as text. */
function localKey(column: Prisma.Sql, format: "YYYY-MM-DD" | "YYYY-MM") {
  return Prisma.sql`to_char((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Algiers', ${Prisma.raw(`'${format}'`)})`;
}

// ------------------------------------------------------------
// KPIs, charts and expirations (global or one faculty)
// ------------------------------------------------------------

interface KpiRow {
  activeNow: number;
  activeBefore: number;
  newCurrent: number;
  newPrevious: number;
  revenueCurrent: bigint;
  revenuePrevious: bigint;
  studentsCurrent: number;
  studentsPrevious: number;
}

async function loadKpis(range: StatRange, facultyId: string | null, now: Date) {
  const { current, previous } = statWindows(range, now);
  const students = activeStudentWindows(now);
  const where = scope(facultyId);
  // "Nouveaux": first subscription ever (global) or first one in this faculty
  const [row] = await prisma.$queryRaw<KpiRow[]>`
    SELECT
      (SELECT COUNT(DISTINCT s.user_id) FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
        WHERE s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL' ${where})::int AS "activeNow",
      (SELECT COUNT(DISTINCT s.user_id) FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
        WHERE s.starts_at <= ${current.start} AND s.expires_at > ${current.start} AND s.source <> 'TRIAL' ${where})::int AS "activeBefore",
      f."newCurrent", f."newPrevious",
      r."revenueCurrent", r."revenuePrevious",
      a."studentsCurrent", a."studentsPrevious"
    FROM (
      SELECT COUNT(*) FILTER (WHERE first_at >= ${current.start} AND first_at < ${current.end})::int AS "newCurrent",
             COUNT(*) FILTER (WHERE first_at >= ${previous.start} AND first_at < ${previous.end})::int AS "newPrevious"
      FROM (SELECT s.user_id, MIN(s.created_at) AS first_at
            FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
            WHERE s.source <> 'TRIAL' ${where} GROUP BY s.user_id) firsts
    ) f,
    (
      SELECT COALESCE(SUM(p.amount_dzd) FILTER (WHERE p.reviewed_at >= ${current.start}), 0)::bigint AS "revenueCurrent",
             COALESCE(SUM(p.amount_dzd) FILTER (WHERE p.reviewed_at < ${previous.end}), 0)::bigint AS "revenuePrevious"
      FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
      WHERE p.status = 'APPROVED' AND p.reviewed_at >= ${previous.start} AND p.reviewed_at < ${current.end} ${where}
    ) r,
    (
      SELECT COUNT(DISTINCT ss.user_id) FILTER (WHERE sq.answered_at >= ${students.current.start})::int AS "studentsCurrent",
             COUNT(DISTINCT ss.user_id) FILTER (WHERE sq.answered_at < ${students.previous.end})::int AS "studentsPrevious"
      FROM session_questions sq
      JOIN study_sessions ss ON ss.id = sq.session_id
      JOIN faculty_years fy ON fy.id = ss.faculty_year_id
      WHERE sq.answered_at >= ${students.previous.start} AND sq.answered_at < ${now} ${where}
    ) a`;
  return {
    activeSubscribers: { current: row.activeNow, previous: row.activeBefore },
    newSubscribers: { current: row.newCurrent, previous: row.newPrevious },
    revenue: { current: Number(row.revenueCurrent), previous: Number(row.revenuePrevious) },
    activeStudents: { current: row.studentsCurrent, previous: row.studentsPrevious },
  };
}

async function loadRevenueByMonth(facultyId: string | null, now: Date) {
  const months = lastMonths(now, REVENUE_MONTHS);
  const { start } = statWindows("12m", now).current;
  const rows = await prisma.$queryRaw<{ key: string; value: bigint }[]>`
    SELECT ${localKey(Prisma.sql`p.reviewed_at`, "YYYY-MM")} AS "key", SUM(p.amount_dzd)::bigint AS "value"
    FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
    WHERE p.status = 'APPROVED' AND p.reviewed_at >= ${start} AND p.reviewed_at < ${now} ${scope(facultyId)}
    GROUP BY 1`;
  return fillSeries(months, rows.map((r) => ({ key: r.key, value: Number(r.value) })));
}

async function loadAnswersByDay(facultyId: string | null, now: Date) {
  const days = lastDays(now, ACTIVITY_DAYS);
  const { start } = statWindows("30d", now).current;
  const rows = await prisma.$queryRaw<{ key: string; value: number }[]>`
    SELECT ${localKey(Prisma.sql`sq.answered_at`, "YYYY-MM-DD")} AS "key", COUNT(*)::int AS "value"
    FROM session_questions sq
    JOIN study_sessions ss ON ss.id = sq.session_id
    JOIN faculty_years fy ON fy.id = ss.faculty_year_id
    WHERE sq.answered_at >= ${start} AND sq.answered_at < ${now} ${scope(facultyId)}
    GROUP BY 1`;
  return fillSeries(days, rows);
}

/** Global: active subscribers per faculty (every faculty that has some); faculty: per level. */
async function loadBars(facultyId: string | null, now: Date): Promise<BarItem[]> {
  if (!facultyId) {
    const rows = await prisma.$queryRaw<{ id: string; name: string; color: string; isActive: boolean; value: number }[]>`
      SELECT f.id, f.name, f.color, f.is_active AS "isActive", COUNT(DISTINCT s.user_id)::int AS "value"
      FROM faculties f
      JOIN faculty_years fy ON fy.faculty_id = f.id
      JOIN subscriptions s ON s.faculty_year_id = fy.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL'
      GROUP BY f.id
      ORDER BY "value" DESC, f.sort_order, f.name`;
    return rows.map((r) => ({ key: r.id, label: r.name, value: r.value, facultyColor: r.color, hidden: !r.isActive }));
  }
  const rows = await prisma.$queryRaw<{ id: string; slug: string; name: string; isActive: boolean; value: number }[]>`
    SELECT fy.id, y.slug, y.name, fy.is_active AS "isActive",
           (SELECT COUNT(DISTINCT s.user_id) FROM subscriptions s
             WHERE s.faculty_year_id = fy.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL')::int AS "value"
    FROM faculty_years fy JOIN study_years y ON y.id = fy.study_year_id
    WHERE fy.faculty_id = ${facultyId}
    ORDER BY y.sort_order, y.name`;
  return rows.map((r) => ({ key: r.id, label: levelShort(r), value: r.value, facultyColor: null, hidden: !r.isActive }));
}

async function loadExpirations(facultyId: string | null, now: Date): Promise<ExpirationRow[]> {
  const until = new Date(now.getTime() + EXPIRATION_DAYS * DAY_MS);
  const rows = await prisma.$queryRaw<
    { facultyYearId: string; facultyId: string; studyYearId: string; slug: string; levelName: string; facultyName: string; color: string; count: number }[]
  >`
    SELECT fy.id AS "facultyYearId", fy.faculty_id AS "facultyId", fy.study_year_id AS "studyYearId",
           y.slug, y.name AS "levelName", f.name AS "facultyName", f.color, COUNT(DISTINCT s.user_id)::int AS "count"
    FROM subscriptions s
    JOIN faculty_years fy ON fy.id = s.faculty_year_id
    JOIN study_years y ON y.id = fy.study_year_id
    JOIN faculties f ON f.id = fy.faculty_id
    WHERE s.starts_at <= ${now} AND s.expires_at > ${now} AND s.expires_at <= ${until} AND s.source <> 'TRIAL' ${scope(facultyId)}
      AND NOT EXISTS (
        SELECT 1 FROM subscriptions later
        WHERE later.user_id = s.user_id AND later.faculty_year_id = s.faculty_year_id AND later.expires_at > s.expires_at
      )
    GROUP BY fy.id, y.slug, y.name, y.sort_order, f.name, f.color, f.sort_order
    ORDER BY "count" DESC, f.sort_order, y.sort_order`;
  return rows.map((r) => ({
    facultyYearId: r.facultyYearId,
    facultyId: r.facultyId,
    studyYearId: r.studyYearId,
    label: `${levelShort({ slug: r.slug, name: r.levelName })} · ${r.facultyName}`,
    facultyColor: r.color,
    count: r.count,
  }));
}

export async function loadBusinessStats(range: StatRange, facultyId: string | null, now: Date = new Date()): Promise<BusinessStats> {
  const [kpis, bars, revenueByMonth, answersByDay, expirations] = await Promise.all([
    loadKpis(range, facultyId, now),
    loadBars(facultyId, now),
    loadRevenueByMonth(facultyId, now),
    loadAnswersByDay(facultyId, now),
    loadExpirations(facultyId, now),
  ]);
  return { range, kpis, bars, revenueByMonth, answersByDay, expirations };
}

/** `/admin` (no faculty) or one faculty's home; cached a few minutes per range and faculty. */
export async function getBusinessStats(range: StatRange, facultyId: string | null): Promise<BusinessStats> {
  "use cache";
  cacheLife("minutes");
  return loadBusinessStats(range, facultyId);
}

// ------------------------------------------------------------
// Per-faculty table (`/admin`)
// ------------------------------------------------------------

interface BreakdownRaw {
  id: string;
  slug: string;
  name: string;
  color: string;
  isActive: boolean;
  openLevels: number;
  activeSubscribers: number;
  revenue: bigint;
  answers: number;
  interested: number;
  launchPriceEndsAt: Date | null;
}

export async function loadFacultyBreakdown(range: StatRange, now: Date = new Date()): Promise<FacultyBreakdownRow[]> {
  const { current } = statWindows(range, now);
  const rows = await prisma.$queryRaw<BreakdownRaw[]>`
    SELECT f.id, f.slug, f.name, f.color, f.is_active AS "isActive",
           (SELECT COUNT(*) FROM faculty_years fy WHERE fy.faculty_id = f.id AND fy.is_active)::int AS "openLevels",
           (SELECT COUNT(DISTINCT s.user_id) FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
             WHERE fy.faculty_id = f.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL')::int AS "activeSubscribers",
           (SELECT COALESCE(SUM(p.amount_dzd), 0) FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
             WHERE fy.faculty_id = f.id AND p.status = 'APPROVED'
               AND p.reviewed_at >= ${current.start} AND p.reviewed_at < ${current.end})::bigint AS "revenue",
           (SELECT COUNT(*) FROM session_questions sq
             JOIN study_sessions ss ON ss.id = sq.session_id
             JOIN faculty_years fy ON fy.id = ss.faculty_year_id
             WHERE fy.faculty_id = f.id AND sq.answered_at >= ${current.start} AND sq.answered_at < ${current.end})::int AS "answers",
           (SELECT COUNT(*) FROM faculty_interests i WHERE i.faculty_id = f.id AND i.notified_at IS NULL)::int AS "interested",
           (SELECT MAX(fy.promo_ends_at) FROM faculty_years fy
             WHERE fy.faculty_id = f.id AND fy.is_active AND fy.promo_ends_at > ${now}) AS "launchPriceEndsAt"
    FROM faculties f
    ORDER BY f.sort_order, f.name`;
  return sortBreakdown(
    rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      color: r.color,
      isActive: r.isActive,
      openLevels: r.openLevels,
      activeSubscribers: r.activeSubscribers,
      revenue: Number(r.revenue),
      answers: r.answers,
      interested: r.openLevels === 0 ? r.interested : null,
      launchPriceEndsAt: r.launchPriceEndsAt?.toISOString() ?? null,
    })),
  );
}

export async function getFacultyBreakdown(range: StatRange): Promise<FacultyBreakdownRow[]> {
  "use cache";
  cacheLife("minutes");
  return loadFacultyBreakdown(range);
}

// ------------------------------------------------------------
// Content health per level (faculty home)
// ------------------------------------------------------------

interface HealthRaw {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  published: number;
  drafts: number;
  withoutExplanation: number;
  emptyExams: number;
  openReports: number;
  moduleIds: string[];
}

export async function loadContentHealth(facultyId: string, now: Date = new Date()): Promise<ContentHealthRow[]> {
  const [levels, exams] = await Promise.all([
    prisma.$queryRaw<HealthRaw[]>`
      SELECT fy.id, y.slug, y.name, fy.is_active AS "isActive",
             COALESCE(q.published, 0)::int AS "published",
             COALESCE(q.drafts, 0)::int AS "drafts",
             COALESCE(q.without_explanation, 0)::int AS "withoutExplanation",
             (SELECT COUNT(*) FROM exams e JOIN modules m ON m.id = e.module_id
               WHERE m.faculty_year_id = fy.id
                 AND NOT EXISTS (SELECT 1 FROM questions qq WHERE qq.exam_id = e.id AND qq.deleted_at IS NULL))::int AS "emptyExams",
             (SELECT COUNT(*) FROM question_reports r
               JOIN questions qq ON qq.id = r.question_id
               JOIN exams e ON e.id = qq.exam_id
               JOIN modules m ON m.id = e.module_id
               WHERE m.faculty_year_id = fy.id AND r.status = 'OPEN' AND qq.deleted_at IS NULL)::int AS "openReports",
             COALESCE((SELECT array_agg(m.id ORDER BY m.sort_order) FROM modules m WHERE m.faculty_year_id = fy.id), '{}') AS "moduleIds"
      FROM faculty_years fy
      JOIN study_years y ON y.id = fy.study_year_id
      LEFT JOIN LATERAL (
        SELECT COUNT(*) FILTER (WHERE qq.status = 'PUBLISHED') AS published,
               COUNT(*) FILTER (WHERE qq.status = 'DRAFT') AS drafts,
               COUNT(*) FILTER (WHERE qq.status = 'PUBLISHED' AND COALESCE(btrim(qq.explanation), '') = '') AS without_explanation
        FROM questions qq JOIN exams e ON e.id = qq.exam_id JOIN modules m ON m.id = e.module_id
        WHERE m.faculty_year_id = fy.id AND qq.deleted_at IS NULL
      ) q ON true
      WHERE fy.faculty_id = ${facultyId}
      ORDER BY y.sort_order, y.name`,
    prisma.$queryRaw<CoverageExamRow[]>`
      SELECT e.id, e.module_id AS "moduleId", e.kind::text AS "kind", e.exam_year AS "examYear", e.period::text AS "period",
             COUNT(qq.id) FILTER (WHERE qq.status = 'PUBLISHED')::int AS "published",
             COUNT(qq.id) FILTER (WHERE qq.status = 'DRAFT')::int AS "drafts"
      FROM exams e
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      LEFT JOIN questions qq ON qq.exam_id = e.id AND qq.deleted_at IS NULL
      WHERE fy.faculty_id = ${facultyId}
      GROUP BY e.id`,
  ]);
  return levels.map((l) => ({
    facultyYearId: l.id,
    label: levelShort(l),
    hidden: !l.isActive,
    published: l.published,
    drafts: l.drafts,
    withoutExplanation: l.withoutExplanation,
    emptyExams: l.emptyExams,
    openReports: l.openReports,
    coverage: coverageOf(l.moduleIds, exams, now),
  }));
}

export async function getContentHealth(facultyId: string): Promise<ContentHealthRow[]> {
  "use cache";
  cacheLife("minutes");
  return loadContentHealth(facultyId);
}
