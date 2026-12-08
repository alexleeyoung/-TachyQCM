import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { nameKey } from "@/lib/admin/courses";
import type { MoveDirection } from "@/lib/admin/reorder";
import { prisma } from "@/lib/prisma";
import { writeAudit, writeAudits } from "@/server/audit";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { applyMoves, CHANGED_MEANWHILE, rethrowUnique } from "@/server/admin/structure";
import type { AdminCourse, AdminYearChip, AdminYearTree } from "@/types/admin-structure";

// Every function works inside one faculty (`facultyId`, from the admin URL): a module or
// course of another faculty is refused like a missing one.

type Tx = Prisma.TransactionClient;

const MODULE_TAKEN = "Un module de cette année porte déjà ce nom.";
const COURSE_TAKEN = "Un cours de ce module porte déjà ce nom.";
const TARGET_TAKEN = "Le module choisi a déjà un cours de ce nom.";
const ORDER = [{ sortOrder: "asc" as const }, { name: "asc" as const }];

// ------------------------------------------------------------
// Read
// ------------------------------------------------------------

/**
 * One faculty's year chosen by level slug (first year when unknown), its modules and
 * every course with its usage counts. Chips: that faculty's years, hidden ones included
 * (`id` = FacultyYear id). Null when the faculty has no opened year.
 */
export async function getYearTree(facultyId: string, yearSlug: string | undefined): Promise<AdminYearTree | null> {
  const rows = await prisma.facultyYear.findMany({
    where: { facultyId },
    orderBy: [{ studyYear: { sortOrder: "asc" } }, { studyYear: { name: "asc" } }],
    select: { id: true, isActive: true, studyYear: { select: { name: true, slug: true } } },
  });
  const years: AdminYearChip[] = rows.map((r) => ({ id: r.id, name: r.studyYear.name, slug: r.studyYear.slug, isActive: r.isActive }));
  const year = years.find((y) => y.slug === yearSlug) ?? years[0];
  if (!year) return null;

  const [modules, courses] = await Promise.all([
    prisma.module.findMany({
      where: { facultyYearId: year.id },
      orderBy: ORDER,
      select: { id: true, name: true, sortOrder: true, _count: { select: { exams: true } } },
    }),
    prisma.$queryRaw<AdminCourse[]>`
      SELECT c.id, c.module_id AS "moduleId", c.name, c.sort_order AS "sortOrder",
             COALESCE(q.published, 0)::int AS "published",
             COALESCE(q.drafts, 0)::int AS "drafts",
             COALESCE(q.total, 0)::int AS "questionsTotal",
             COALESCE(q.exams, 0)::int AS "examsCount",
             (SELECT COUNT(*) FROM session_courses sc WHERE sc.course_id = c.id)::int AS "sessionsCount",
             (SELECT COUNT(*) FROM user_course_stats s WHERE s.course_id = c.id)::int AS "statsCount"
      FROM courses c
      JOIN modules m ON m.id = c.module_id
      LEFT JOIN LATERAL (
        SELECT COUNT(*) FILTER (WHERE status = 'PUBLISHED' AND deleted_at IS NULL) AS published,
               COUNT(*) FILTER (WHERE status = 'DRAFT' AND deleted_at IS NULL) AS drafts,
               COUNT(*) AS total,
               COUNT(DISTINCT exam_id) FILTER (WHERE deleted_at IS NULL) AS exams
        FROM questions WHERE course_id = c.id
      ) q ON true
      WHERE m.faculty_year_id = ${year.id}
      ORDER BY c.sort_order, c.name`,
  ]);

  return {
    year,
    years,
    modules: modules.map(({ _count, ...m }) => {
      const own = courses.filter((c) => c.moduleId === m.id);
      return {
        ...m,
        coursesCount: own.length,
        publishedCount: own.reduce((sum, c) => sum + c.published, 0),
        examsCount: _count.exams,
      };
    }),
    courses,
  };
}

// ------------------------------------------------------------
// Modules
// ------------------------------------------------------------

/** Accent- and case-insensitive: "Pédiatrie" and "pediatrie" can't both exist. */
function assertNameFree(names: readonly { id: string; name: string }[], name: string, message: string, exceptId?: string) {
  const key = nameKey(name);
  if (names.some((n) => n.id !== exceptId && nameKey(n.name) === key)) throw new AdminError(message);
}

function nextOrder(rows: readonly { sortOrder: number }[]): number {
  return rows.reduce((max, r) => Math.max(max, r.sortOrder + 1), 0);
}

async function findModule(tx: Tx, facultyId: string, id: string) {
  const mod = await tx.module.findFirst({
    where: { id, facultyYear: { facultyId } },
    select: { name: true, facultyYearId: true, sortOrder: true, _count: { select: { courses: true, exams: true } } },
  });
  if (!mod) throw new AdminError(NOT_IN_FACULTY);
  return mod;
}

export async function createModule(actorId: string, facultyId: string, facultyYearId: string, name: string): Promise<{ id: string }> {
  return prisma
    .$transaction(async (tx) => {
      const year = await tx.facultyYear.findFirst({ where: { id: facultyYearId, facultyId }, select: { id: true } });
      if (!year) throw new AdminError(NOT_IN_FACULTY);
      const siblings = await tx.module.findMany({ where: { facultyYearId }, select: { id: true, name: true, sortOrder: true } });
      assertNameFree(siblings, name, MODULE_TAKEN);
      const data = { facultyYearId, name, sortOrder: nextOrder(siblings) };
      const created = await tx.module.create({ data, select: { id: true } });
      await writeAudit(tx, { actorId, action: "CREATE", entityType: "module", entityId: created.id, facultyId, after: data });
      return created;
    })
    .catch(rethrowUnique(MODULE_TAKEN));
}

export async function renameModule(actorId: string, facultyId: string, id: string, name: string, expectedName: string): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      const mod = await findModule(tx, facultyId, id);
      const siblings = await tx.module.findMany({ where: { facultyYearId: mod.facultyYearId }, select: { id: true, name: true } });
      assertNameFree(siblings, name, MODULE_TAKEN, id);
      const claimed = await tx.module.updateMany({ where: { id, name: expectedName }, data: { name } });
      if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "module", entityId: id, facultyId, before: { name: expectedName }, after: { name } });
    })
    .catch(rethrowUnique(MODULE_TAKEN));
}

export type DeleteModuleResult = { ok: true } | { ok: false; coursesCount: number; examsCount: number };

/** Only an empty module (no course, no exam). */
export async function deleteModule(actorId: string, facultyId: string, id: string): Promise<DeleteModuleResult> {
  return prisma.$transaction(async (tx) => {
    const mod = await findModule(tx, facultyId, id);
    const { courses, exams } = mod._count;
    if (courses > 0 || exams > 0) return { ok: false, coursesCount: courses, examsCount: exams };
    await tx.module.delete({ where: { id }, select: { id: true } });
    const before = { name: mod.name, facultyYearId: mod.facultyYearId, sortOrder: mod.sortOrder };
    await writeAudit(tx, { actorId, action: "DELETE", entityType: "module", entityId: id, facultyId, before });
    return { ok: true };
  });
}

export async function moveModule(actorId: string, facultyId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const mod = await findModule(tx, facultyId, id);
    const list = await tx.module.findMany({ where: { facultyYearId: mod.facultyYearId }, orderBy: ORDER, select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "module", actorId, facultyId, (rowId, sortOrder) =>
      tx.module.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  });
}

// ------------------------------------------------------------
// Courses
// ------------------------------------------------------------

/** One course or a pasted list, added at the end of the module in the given order. */
export async function createCourses(
  actorId: string,
  facultyId: string,
  moduleId: string,
  names: readonly string[],
): Promise<{ ids: string[] }> {
  return prisma
    .$transaction(async (tx) => {
      await findModule(tx, facultyId, moduleId);
      const siblings = await tx.course.findMany({ where: { moduleId }, select: { id: true, name: true, sortOrder: true } });
      const taken = [...siblings];
      for (const name of names) {
        assertNameFree(taken, name, names.length === 1 ? COURSE_TAKEN : `« ${name} » existe déjà dans ce module.`);
        taken.push({ id: "", name, sortOrder: 0 });
      }
      const start = nextOrder(siblings);
      const created = await tx.course.createManyAndReturn({
        data: names.map((name, i) => ({ moduleId, name, sortOrder: start + i })),
        select: { id: true, name: true, sortOrder: true },
      });
      await writeAudits(
        tx,
        created.map((c) => ({
          actorId,
          action: "CREATE" as const,
          entityType: "course",
          entityId: c.id,
          facultyId,
          after: { moduleId, name: c.name, sortOrder: c.sortOrder },
        })),
      );
      return { ids: created.map((c) => c.id) };
    })
    .catch(rethrowUnique(COURSE_TAKEN));
}

async function findCourse(tx: Tx, facultyId: string, id: string) {
  const course = await tx.course.findFirst({
    where: { id, module: { facultyYear: { facultyId } } },
    select: { id: true, name: true, moduleId: true, sortOrder: true, module: { select: { facultyYearId: true } } },
  });
  if (!course) throw new AdminError(NOT_IN_FACULTY);
  return course;
}

export async function renameCourse(actorId: string, facultyId: string, id: string, name: string, expectedName: string): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      const course = await findCourse(tx, facultyId, id);
      const siblings = await tx.course.findMany({ where: { moduleId: course.moduleId }, select: { id: true, name: true } });
      assertNameFree(siblings, name, COURSE_TAKEN, id);
      const claimed = await tx.course.updateMany({ where: { id, name: expectedName }, data: { name } });
      if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "course", entityId: id, facultyId, before: { name: expectedName }, after: { name } });
    })
    .catch(rethrowUnique(COURSE_TAKEN));
}

export interface CourseUsage {
  questions: number;
  sessions: number;
  stats: number;
}

async function courseUsage(tx: Tx, id: string): Promise<CourseUsage> {
  // One at a time: an interactive transaction runs on a single connection
  const questions = await tx.question.count({ where: { courseId: id } });
  const sessions = await tx.sessionCourse.count({ where: { courseId: id } });
  const stats = await tx.userCourseStat.count({ where: { courseId: id } });
  return { questions, sessions, stats };
}

export type DeleteCourseResult = { ok: true } | ({ ok: false } & CourseUsage);

/**
 * Only a course nothing points to: no question (soft-deleted ones included),
 * never chosen in a session, no student statistics. Otherwise: merge it.
 */
export async function deleteCourse(actorId: string, facultyId: string, id: string): Promise<DeleteCourseResult> {
  return prisma.$transaction(async (tx) => {
    const course = await findCourse(tx, facultyId, id);
    const usage = await courseUsage(tx, id);
    if (usage.questions > 0 || usage.sessions > 0 || usage.stats > 0) return { ok: false, ...usage };
    await tx.course.delete({ where: { id }, select: { id: true } });
    const before = { name: course.name, moduleId: course.moduleId, sortOrder: course.sortOrder };
    await writeAudit(tx, { actorId, action: "DELETE", entityType: "course", entityId: id, facultyId, before });
    return { ok: true };
  });
}

export async function moveCourse(actorId: string, facultyId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const course = await findCourse(tx, facultyId, id);
    const list = await tx.course.findMany({ where: { moduleId: course.moduleId }, orderBy: ORDER, select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "course", actorId, facultyId, (rowId, sortOrder) =>
      tx.course.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  });
}

/**
 * Moves everything of `sourceId` into `targetId` (same module), then deletes
 * `sourceId`: questions, session course filters (no duplicate rows), student
 * statistics (counts added, latest answer date kept, as `mergeStats`).
 */
export async function mergeCourses(actorId: string, facultyId: string, sourceId: string, targetId: string): Promise<CourseUsage> {
  return prisma.$transaction(
    async (tx) => {
      const source = await findCourse(tx, facultyId, sourceId);
      const target = await findCourse(tx, facultyId, targetId);
      if (source.id === target.id) throw new AdminError("Choisis un autre cours.");
      if (source.moduleId !== target.moduleId) throw new AdminError("On ne fusionne que deux cours du même module.");
      const moved = await courseUsage(tx, sourceId);

      await tx.question.updateMany({ where: { courseId: sourceId }, data: { courseId: targetId } });

      await tx.$executeRaw`
        INSERT INTO session_courses (session_id, course_id)
        SELECT session_id, ${targetId} FROM session_courses WHERE course_id = ${sourceId}
        ON CONFLICT DO NOTHING`;
      await tx.sessionCourse.deleteMany({ where: { courseId: sourceId } });

      await tx.$executeRaw`
        INSERT INTO user_course_stats (user_id, course_id, answered_count, correct_count, last_answered_at)
        SELECT user_id, ${targetId}, answered_count, correct_count, last_answered_at
        FROM user_course_stats WHERE course_id = ${sourceId}
        ON CONFLICT (user_id, course_id) DO UPDATE SET
          answered_count = user_course_stats.answered_count + EXCLUDED.answered_count,
          correct_count = user_course_stats.correct_count + EXCLUDED.correct_count,
          last_answered_at = GREATEST(user_course_stats.last_answered_at, EXCLUDED.last_answered_at)`;
      await tx.userCourseStat.deleteMany({ where: { courseId: sourceId } });

      await tx.course.delete({ where: { id: sourceId }, select: { id: true } });
      await writeAudit(tx, {
        actorId,
        action: "UPDATE",
        entityType: "course",
        entityId: sourceId,
        facultyId,
        before: { name: source.name, moduleId: source.moduleId, sortOrder: source.sortOrder },
        after: { mergedInto: targetId, moved: { questions: moved.questions, sessions: moved.sessions, stats: moved.stats } },
      });
      return moved;
    },
    { timeout: 20_000 },
  );
}

/**
 * A course without any question to another module of the same year (a question's
 * course must stay in its exam's module), added at the end of that module.
 */
export async function moveCourseToModule(actorId: string, facultyId: string, id: string, moduleId: string): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      const course = await findCourse(tx, facultyId, id);
      if (course.moduleId === moduleId) throw new AdminError("Le cours est déjà dans ce module.");
      // Same year as the course, so in this faculty too
      const target = await tx.module.findUnique({ where: { id: moduleId }, select: { facultyYearId: true } });
      if (!target || target.facultyYearId !== course.module.facultyYearId) throw new AdminError("Choisis un module de la même année.");
      if ((await tx.question.count({ where: { courseId: id } })) > 0) {
        throw new AdminError("Ce cours a des questions : il doit rester dans le module de leurs examens.");
      }
      const siblings = await tx.course.findMany({ where: { moduleId }, select: { id: true, name: true, sortOrder: true } });
      assertNameFree(siblings, course.name, TARGET_TAKEN);
      const sortOrder = nextOrder(siblings);
      await tx.course.update({ where: { id }, data: { moduleId, sortOrder }, select: { id: true } });
      await writeAudit(tx, {
        actorId,
        action: "UPDATE",
        entityType: "course",
        entityId: id,
        facultyId,
        before: { moduleId: course.moduleId, sortOrder: course.sortOrder },
        after: { moduleId, sortOrder },
      });
    })
    .catch(rethrowUnique(TARGET_TAKEN));
}
