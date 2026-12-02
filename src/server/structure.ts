import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { prisma } from "@/lib/prisma";
import type { CourseExamCount } from "@/lib/sessions/insights";
import type { ShellModule } from "@/types/dashboard";

/**
 * Cache tag of the year structure (modules, courses, published-question counts).
 * The admin content features must expire it after changing modules, courses or
 * question status: `updateTag(STRUCTURE_CACHE_TAG)` in Server Actions (the admin
 * sees the change at once), `revalidateTag(STRUCTURE_CACHE_TAG, "max")` in Route
 * Handlers (Next 16 requires the profile argument). Until then the sidebar can be
 * up to the `hours` profile out of date.
 */
export const STRUCTURE_CACHE_TAG = "structure";

/** Modules of one year with their courses and published-question counts (no cache). */
export async function loadYearModules(yearId: string): Promise<ShellModule[]> {
  const modules = await prisma.module.findMany({
    where: { studyYearId: yearId },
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

/**
 * Cached version, shared by every user of the year. Only works inside Next
 * (`cacheComponents`); scripts use loadYearModules.
 */
export async function getYearModules(yearId: string): Promise<ShellModule[]> {
  "use cache";
  cacheTag(STRUCTURE_CACHE_TAG);
  cacheLife("hours");
  return loadYearModules(yearId);
}

/** Number of distinct exams each course of the year appears in (published questions only, no cache). */
export async function loadYearCourseExamCounts(yearId: string): Promise<CourseExamCount[]> {
  return prisma.$queryRaw<CourseExamCount[]>`
    SELECT q.course_id AS "courseId", COUNT(DISTINCT q.exam_id)::int AS "examCount"
    FROM questions q
    JOIN courses c ON c.id = q.course_id
    JOIN modules m ON m.id = c.module_id
    WHERE m.study_year_id = ${yearId} AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
    GROUP BY q.course_id`;
}

/** Cached version (same tag as the structure: it changes with questions). */
export async function getYearCourseExamCounts(yearId: string): Promise<CourseExamCount[]> {
  "use cache";
  cacheTag(STRUCTURE_CACHE_TAG);
  cacheLife("hours");
  return loadYearCourseExamCounts(yearId);
}
