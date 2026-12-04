import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";

import type { Role } from "@/lib/auth/devices";
import { currentPrice } from "@/lib/faculty/price";
import { prisma } from "@/lib/prisma";
import { STRUCTURE_CACHE_TAG } from "@/server/structure";
import type { FacultyLanding, FacultyRef, PickerFaculty } from "@/types/faculty";

/**
 * Cache tag of the faculty list and faculty lookups. Admin faculty changes (part 4)
 * must expire it: `updateTag(FACULTIES_CACHE_TAG)` in Server Actions.
 */
export const FACULTIES_CACHE_TAG = "faculties";

/** Per-faculty structure tag (part 3 moves every structure cache onto it). */
export function facultyStructureTag(facultyId: string): string {
  return `structure:${facultyId}`;
}

export interface FacultySummary extends FacultyRef {
  isActive: boolean;
}

const FACULTY_SELECT = {
  id: true,
  slug: true,
  name: true,
  fullName: true,
  code: true,
  color: true,
  emblemKey: true,
  isActive: true,
} as const;

/** Active faculties in picker order (no cache). */
export function loadActiveFaculties(): Promise<FacultySummary[]> {
  return prisma.faculty.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: FACULTY_SELECT,
  });
}

export async function getActiveFaculties(): Promise<FacultySummary[]> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG);
  cacheLife("hours");
  return loadActiveFaculties();
}

/** One faculty by its URL slug, active or not (no cache). */
export function loadFacultyBySlug(slug: string): Promise<FacultySummary | null> {
  return prisma.faculty.findUnique({ where: { slug }, select: FACULTY_SELECT });
}

export async function getFacultyBySlug(slug: string): Promise<FacultySummary | null> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG);
  cacheLife("hours");
  return loadFacultyBySlug(slug);
}

/** The faculty of the URL (`params.faculty`), or the 404 page. Inactive faculties are checked by the layout. */
export async function resolveFaculty(slug: string): Promise<FacultySummary> {
  const faculty = await getFacultyBySlug(slug);
  if (!faculty) notFound();
  return faculty;
}

/** Slug of a faculty year's faculty (session links after creating a session). */
export async function getFacultySlugOfYear(facultyYearId: string): Promise<string | null> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG);
  cacheLife("hours");
  const year = await prisma.facultyYear.findUnique({ where: { id: facultyYearId }, select: { faculty: { select: { slug: true } } } });
  return year?.faculty.slug ?? null;
}

/** Slug of the faculty every row was attached to by the part 1 migration. */
const ADMIN_FACULTY_SLUG = "alger";

/**
 * TEMPORARY, admin only. TODO(faculty-4): the admin works inside a faculty from the URL
 * (`/admin/[faculty]/…`). Until then the admin screens work on Alger.
 */
export async function getAdminFaculty(): Promise<FacultySummary> {
  const faculty = await getFacultyBySlug(ADMIN_FACULTY_SLUG);
  if (!faculty) throw new Error(`Faculty "${ADMIN_FACULTY_SLUG}" is missing`);
  return faculty;
}

/** Same, without Next's cache (check scripts). TODO(faculty-4): remove with getAdminFaculty. */
export async function loadAdminFaculty(): Promise<FacultySummary> {
  const faculty = await loadFacultyBySlug(ADMIN_FACULTY_SLUG);
  if (!faculty) throw new Error(`Faculty "${ADMIN_FACULTY_SLUG}" is missing`);
  return faculty;
}

// ------------------------------------------------------------
// Public pages: picker and landing (cached, identical for everyone)
// ------------------------------------------------------------

interface FacultyCountRow {
  facultyId: string;
  exams: number;
  questions: number;
}

/** Published content per active faculty: exams with at least one published question, published questions. */
async function loadFacultyCounts(): Promise<Map<string, FacultyCountRow>> {
  const rows = await prisma.$queryRaw<FacultyCountRow[]>`
    SELECT fy.faculty_id AS "facultyId",
           COUNT(DISTINCT e.id)::int AS "exams",
           COUNT(q.id)::int AS "questions"
    FROM faculty_years fy
    JOIN modules m ON m.faculty_year_id = fy.id
    JOIN exams e ON e.module_id = m.id
    JOIN questions q ON q.exam_id = e.id AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
    WHERE fy.is_active
    GROUP BY fy.faculty_id`;
  return new Map(rows.map((r) => [r.facultyId, r]));
}

/** Every active faculty with its open levels and content numbers (no cache). */
export async function loadPickerFaculties(): Promise<PickerFaculty[]> {
  const [faculties, years, counts] = await Promise.all([
    loadActiveFaculties(),
    prisma.facultyYear.findMany({
      where: { isActive: true, faculty: { isActive: true } },
      orderBy: { studyYear: { sortOrder: "asc" } },
      select: { facultyId: true, studyYear: { select: { slug: true, name: true, unlocksAllYears: true } } },
    }),
    loadFacultyCounts(),
  ]);
  return faculties.map((f) => {
    const levels = years.filter((y) => y.facultyId === f.id).map((y) => y.studyYear);
    const count = counts.get(f.id);
    return {
      id: f.id,
      slug: f.slug,
      name: f.name,
      fullName: f.fullName,
      code: f.code,
      color: f.color,
      emblemKey: f.emblemKey,
      levels,
      exams: count?.exams ?? 0,
      questions: count?.questions ?? 0,
    };
  });
}

export async function getPickerFaculties(): Promise<PickerFaculty[]> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG, STRUCTURE_CACHE_TAG);
  cacheLife("hours");
  return loadPickerFaculties();
}

interface LandingModuleRow {
  facultyYearId: string;
  moduleId: string;
  moduleName: string;
  exams: number;
  questions: number;
  fromYear: number | null;
  toYear: number | null;
}

/**
 * A faculty's public page: offers, numbers and, per level, its modules with exam
 * counts and the exam years covered. Never a question, an option or a correction.
 */
export async function loadFacultyLanding(facultyId: string, now: Date): Promise<FacultyLanding> {
  const [years, modules] = await Promise.all([
    prisma.facultyYear.findMany({
      where: { facultyId, isActive: true },
      orderBy: { studyYear: { sortOrder: "asc" } },
      select: {
        id: true,
        priceDzd: true,
        promoPriceDzd: true,
        promoEndsAt: true,
        studyYear: { select: { slug: true, name: true, unlocksAllYears: true } },
      },
    }),
    // Published content only: an exam counts when it has a published question
    prisma.$queryRaw<LandingModuleRow[]>`
      SELECT m.faculty_year_id AS "facultyYearId", m.id AS "moduleId", m.name AS "moduleName",
             COUNT(DISTINCT e.id) FILTER (WHERE q.id IS NOT NULL)::int AS "exams",
             COUNT(q.id)::int AS "questions",
             MIN(e.exam_year) FILTER (WHERE q.id IS NOT NULL) AS "fromYear",
             MAX(e.exam_year) FILTER (WHERE q.id IS NOT NULL) AS "toYear"
      FROM modules m
      JOIN faculty_years fy ON fy.id = m.faculty_year_id AND fy.faculty_id = ${facultyId} AND fy.is_active
      LEFT JOIN exams e ON e.module_id = m.id
      LEFT JOIN questions q ON q.exam_id = e.id AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
      GROUP BY m.faculty_year_id, m.id, m.name, m.sort_order
      ORDER BY m.sort_order, m.name`,
  ]);

  const levels = years.map((y) => {
    const price = currentPrice(y, now);
    const yearModules = modules
      .filter((m) => m.facultyYearId === y.id)
      .map((m) => ({ id: m.moduleId, name: m.moduleName, exams: m.exams, fromYear: m.fromYear, toYear: m.toYear }));
    return {
      id: y.id,
      slug: y.studyYear.slug,
      name: y.studyYear.name,
      unlocksAllYears: y.studyYear.unlocksAllYears,
      price: price.price,
      regularPrice: price.regularPrice,
      promoEndsAt: price.promoEndsAt?.toISOString() ?? null,
      modules: yearModules,
    };
  });
  const toYears = modules.map((m) => m.toYear).filter((y): y is number => y !== null);
  return {
    levels,
    totals: {
      modules: modules.length,
      exams: modules.reduce((n, m) => n + m.exams, 0),
      questions: modules.reduce((n, m) => n + m.questions, 0),
      latestExamYear: toYears.length > 0 ? Math.max(...toYears) : null,
    },
  };
}

/**
 * Cached per faculty. The launch price is computed when the entry is made, so its end
 * can show up to the `hours` profile late (the subscription page computes it live).
 */
export async function getFacultyLanding(facultyId: string): Promise<FacultyLanding> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG, STRUCTURE_CACHE_TAG, facultyStructureTag(facultyId));
  cacheLife("hours");
  return loadFacultyLanding(facultyId, new Date());
}

// ------------------------------------------------------------
// Per user (never cached across users)
// ------------------------------------------------------------

/**
 * Active faculties the user can open, in picker order: staff open every active faculty
 * (admins) or their assigned ones (sub admins); students those where they have an
 * active subscription. Used by the faculty switcher and the picker's "Abonné" marks.
 */
export async function getUserFacultyIds(userId: string, role: Role): Promise<string[]> {
  if (role === "ADMIN") return (await getActiveFaculties()).map((f) => f.id);
  if (role === "SUB_ADMIN") {
    const rows = await prisma.staffFaculty.findMany({ where: { userId, faculty: { isActive: true } }, select: { facultyId: true } });
    return rows.map((r) => r.facultyId);
  }
  const now = new Date();
  const rows = await prisma.facultyYear.findMany({
    where: {
      faculty: { isActive: true },
      subscriptions: { some: { userId, startsAt: { lte: now }, expiresAt: { gt: now } } },
    },
    distinct: ["facultyId"],
    select: { facultyId: true },
  });
  return rows.map((r) => r.facultyId);
}

/** Slug of the user's last faculty (`User.lastFacultyId`), if it is still active. */
export async function getLastFacultySlug(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { lastFaculty: { select: { slug: true, isActive: true } } },
  });
  return user?.lastFaculty?.isActive ? user.lastFaculty.slug : null;
}

/**
 * The picker's personal block (decision R1): "Continuer avec …" for the last faculty
 * (cookie first, then the account), the "Abonné" marks and the email for "Me prévenir".
 */
export async function getPickerPersonal(
  userId: string,
  role: Role,
  cookieSlug: string | undefined,
): Promise<{ continueSlug: string | null; subscribedIds: string[]; email: string | null }> {
  const [subscribedIds, active, user] = await Promise.all([
    getUserFacultyIds(userId, role),
    getActiveFaculties(),
    prisma.user.findUnique({ where: { id: userId }, select: { email: true, lastFaculty: { select: { slug: true } } } }),
  ]);
  const isActive = (slug: string | undefined | null) => Boolean(slug && active.some((f) => f.slug === slug));
  const lastSlug = user?.lastFaculty?.slug;
  const continueSlug = isActive(cookieSlug) ? cookieSlug! : isActive(lastSlug) ? lastSlug! : null;
  // Staff "can open" every faculty: the "Abonné" mark is for students only
  return { continueSlug, subscribedIds: role === "USER" ? subscribedIds : [], email: user?.email ?? null };
}

/** Remembers the last faculty on the account (one write per change, never per page). */
export async function rememberLastFaculty(userId: string, facultyId: string): Promise<void> {
  await prisma.user.updateMany({ where: { id: userId, NOT: { lastFacultyId: facultyId } }, data: { lastFacultyId: facultyId } });
}

/**
 * "Me prévenir" on a faculty that isn't open yet. An email already listed for this
 * faculty succeeds silently: nobody can check whether an email is listed.
 */
export async function registerFacultyInterest(facultyId: string, email: string, userId: string | null): Promise<void> {
  await prisma.facultyInterest.createMany({
    data: [{ facultyId, email: email.trim().toLowerCase(), userId }],
    skipDuplicates: true,
  });
}
