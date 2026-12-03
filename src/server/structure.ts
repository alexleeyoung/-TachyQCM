import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { prisma } from "@/lib/prisma";
import { PERIOD_ORDER, type CatalogExam, type ExamPeriod } from "@/lib/sessions/exams";
import type { SourceKind } from "@/lib/sessions/filters";
import type { CourseExamCount } from "@/lib/sessions/insights";
import type { ShellModule } from "@/types/dashboard";

/**
 * Cache tag of the year structure (modules, courses, published-question counts,
 * course exam counts, the exam catalog of getYearExams).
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

interface CatalogExamRow {
  id: string;
  moduleId: string;
  sourceId: string;
  sourceName: string;
  sourceKind: SourceKind;
  examYear: number;
  period: ExamPeriod;
  createdAt: Date;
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
 * counts (no cache). Newest first, then P1 … P6, Rattrapage, Synthèse, then source.
 */
export async function loadYearExams(yearId: string): Promise<CatalogExam[]> {
  const rows = await prisma.$queryRaw<CatalogExamRow[]>`
    SELECT e.id,
           e.module_id AS "moduleId",
           src.id AS "sourceId",
           src.name AS "sourceName",
           src.kind::text AS "sourceKind",
           e.exam_year AS "examYear",
           e.period::text AS "period",
           e.created_at AS "createdAt",
           COUNT(*)::int AS "questionCount",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NULL AND q.question_type = 'QCM')::int AS "qcm",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NULL AND q.question_type = 'QCS')::int AS "qcs",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NULL AND q.question_type = 'QROC')::int AS "qroc",
           COUNT(*) FILTER (WHERE q.clinical_case_id IS NOT NULL)::int AS "inCases",
           COUNT(DISTINCT q.clinical_case_id)::int AS "caseCount",
           array_agg(DISTINCT q.course_id) AS "courseIds"
    FROM exams e
    JOIN modules m ON m.id = e.module_id
    JOIN sources src ON src.id = e.source_id
    JOIN questions q ON q.exam_id = e.id AND q.status = 'PUBLISHED' AND q.deleted_at IS NULL
    WHERE m.study_year_id = ${yearId}
    GROUP BY e.id, src.id
    ORDER BY e.exam_year DESC, array_position(${PERIOD_ORDER}::text[], e.period::text), src.sort_order, src.name`;

  return rows.map((r) => ({
    id: r.id,
    moduleId: r.moduleId,
    source: { id: r.sourceId, name: r.sourceName, kind: r.sourceKind },
    examYear: r.examYear,
    period: r.period,
    createdAt: r.createdAt.toISOString(),
    questionCount: r.questionCount,
    typeCounts: { QCM: r.qcm, QCS: r.qcs, QROC: r.qroc, CAS_CLINIQUE: r.inCases },
    caseCount: r.caseCount,
    courseIds: r.courseIds,
  }));
}

/** Cached version, shared by every user of the year (same tag: it changes with questions). */
export async function getYearExams(yearId: string): Promise<CatalogExam[]> {
  "use cache";
  cacheTag(STRUCTURE_CACHE_TAG);
  cacheLife("hours");
  return loadYearExams(yearId);
}

/** Cached version (same tag as the structure: it changes with questions). */
export async function getYearCourseExamCounts(yearId: string): Promise<CourseExamCount[]> {
  "use cache";
  cacheTag(STRUCTURE_CACHE_TAG);
  cacheLife("hours");
  return loadYearCourseExamCounts(yearId);
}
