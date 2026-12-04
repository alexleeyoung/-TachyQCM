import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { prisma } from "@/lib/prisma";
import { PERIOD_ORDER, type CatalogExam, type ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";
import type { CourseExamCount } from "@/lib/sessions/insights";
import type { ShellModule } from "@/types/dashboard";

/**
 * Cache tag of one faculty's structure (modules, courses, published-question counts,
 * course exam counts, the exam catalog, the landing page numbers). An edit in Oran
 * never empties Alger's entries. Admin content changes expire it:
 * `updateTag(structureTag(facultyId))` in Server Actions, `revalidateTag(tag, "max")`
 * in Route Handlers (Next 16 requires the profile argument).
 */
export function structureTag(facultyId: string): string {
  return `structure:${facultyId}`;
}

/** Tags a cached per-year entry with its faculty's structure tag (one small read, on a cache miss only). */
async function tagYearFaculty(yearId: string): Promise<void> {
  const year = await prisma.facultyYear.findUnique({ where: { id: yearId }, select: { facultyId: true } });
  if (year) cacheTag(structureTag(year.facultyId));
}

// `yearId` is a FacultyYear id everywhere in this file.

/** Modules of one faculty year with their courses and published-question counts (no cache). */
export async function loadYearModules(yearId: string): Promise<ShellModule[]> {
  const modules = await prisma.module.findMany({
    where: { facultyYearId: yearId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      facultyYearId: true,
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
  cacheLife("hours");
  const [modules] = await Promise.all([loadYearModules(yearId), tagYearFaculty(yearId)]);
  return modules;
}

/** Number of distinct exams each course of the year appears in (published questions only, no cache). */
export async function loadYearCourseExamCounts(yearId: string): Promise<CourseExamCount[]> {
  return prisma.$queryRaw<CourseExamCount[]>`
    SELECT q.course_id AS "courseId", COUNT(DISTINCT q.exam_id)::int AS "examCount"
    FROM questions q
    JOIN courses c ON c.id = q.course_id
    JOIN modules m ON m.id = c.module_id
    WHERE m.faculty_year_id = ${yearId} AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
    GROUP BY q.course_id`;
}

interface CatalogExamRow {
  id: string;
  moduleId: string;
  kind: SourceKind;
  examYear: number;
  period: ExamPeriod;
  publishedAt: Date | null;
  questionCount: number;
  qcm: number;
  qcs: number;
  qroc: number;
  inCases: number;
  caseCount: number;
  courseIds: string[];
}

/**
 * Exams of the year that have at least one published question, with their
 * counts (no cache). Newest first, then P1 … P6, Rattrapage, Synthèse, then kind.
 */
export async function loadYearExams(yearId: string): Promise<CatalogExam[]> {
  const rows = await prisma.$queryRaw<CatalogExamRow[]>`
    SELECT e.id,
           e.module_id AS "moduleId",
           e.kind::text AS "kind",
           e.exam_year AS "examYear",
           e.period::text AS "period",
           e.published_at AS "publishedAt",
           COUNT(*)::int AS "questionCount",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NULL AND q.question_type = 'QCM')::int AS "qcm",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NULL AND q.question_type = 'QCS')::int AS "qcs",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NULL AND q.question_type = 'QROC')::int AS "qroc",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NOT NULL)::int AS "inCases",
           COUNT(DISTINCT q.clinical_case_id)::int AS "caseCount",
           array_agg(DISTINCT q.course_id) AS "courseIds"
    FROM exams e
    JOIN modules m ON m.id = e.module_id
    JOIN questions q ON q.exam_id = e.id AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
    WHERE m.faculty_year_id = ${yearId}
    GROUP BY e.id
    ORDER BY e.exam_year DESC, array_position(${PERIOD_ORDER}::text[], e.period::text), e.kind`;

  return rows.map((r) => ({
    id: r.id,
    moduleId: r.moduleId,
    kind: r.kind,
    examYear: r.examYear,
    period: r.period,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    questionCount: r.questionCount,
    typeCounts: { QCM: r.qcm, QCS: r.qcs, QROC: r.qroc, CAS_CLINIQUE: r.inCases },
    caseCount: r.caseCount,
    courseIds: r.courseIds,
  }));
}

/** Cached version, shared by every user of the year (same tag: it changes with questions). */
export async function getYearExams(yearId: string): Promise<CatalogExam[]> {
  "use cache";
  cacheLife("hours");
  const [exams] = await Promise.all([loadYearExams(yearId), tagYearFaculty(yearId)]);
  return exams;
}

/** Cached version (same tag as the structure: it changes with questions). */
export async function getYearCourseExamCounts(yearId: string): Promise<CourseExamCount[]> {
  "use cache";
  cacheLife("hours");
  const [counts] = await Promise.all([loadYearCourseExamCounts(yearId), tagYearFaculty(yearId)]);
  return counts;
}
