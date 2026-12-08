import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { planCopy, type LevelPlan, type StructureModule, type TargetModule } from "@/lib/admin/copy-structure";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/server/audit";
import type { CopyLevelPreview, CopyResult, CopySource } from "@/types/admin-faculties";

// "Copier depuis une autre faculté…" (decision A2): modules and courses only (names and
// order) of the chosen levels, never exams or questions. Kept apart from faculties.ts.

const TX = { timeout: 20_000 };
const ORDER = [{ sortOrder: "asc" as const }, { name: "asc" as const }];

/** Other faculties with their opened levels (step 1 of the dialog). */
export async function listCopySources(targetFacultyId: string): Promise<CopySource[]> {
  const [faculties, here] = await Promise.all([
    prisma.faculty.findMany({
    where: { id: { not: targetFacultyId } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      years: {
        orderBy: { studyYear: { sortOrder: "asc" } },
        select: { studyYearId: true, studyYear: { select: { name: true } }, _count: { select: { modules: true } } },
      },
    },
    }),
    prisma.facultyYear.findMany({ where: { facultyId: targetFacultyId }, select: { studyYearId: true } }),
  ]);
  const openHere = new Set(here.map((y) => y.studyYearId));
  return faculties.map((f) => ({
    id: f.id,
    name: f.name,
    // A level without modules has nothing to copy
    levels: f.years
      .filter((y) => y._count.modules > 0)
      .map((y) => ({ studyYearId: y.studyYearId, name: y.studyYear.name, openHere: openHere.has(y.studyYearId) })),
  }));
}

type Db = Prisma.TransactionClient | typeof prisma;

/** One faculty year with its modules and courses in order. */
async function loadYear(db: Db, facultyId: string, studyYearId: string) {
  return db.facultyYear.findUnique({
    where: { facultyId_studyYearId: { facultyId, studyYearId } },
    select: {
      id: true,
      studyYear: { select: { name: true } },
      modules: {
        orderBy: ORDER,
        select: { id: true, name: true, sortOrder: true, courses: { orderBy: ORDER, select: { name: true, sortOrder: true } } },
      },
    },
  });
}

type LoadedYear = NonNullable<Awaited<ReturnType<typeof loadYear>>>;

const asSource = (year: LoadedYear): StructureModule[] => year.modules.map((m) => ({ name: m.name, courses: m.courses.map((c) => c.name) }));
const asTarget = (year: LoadedYear): TargetModule[] =>
  year.modules.map((m) => ({ id: m.id, name: m.name, courses: m.courses.map((c) => c.name) }));

/** Both years of a level, or a French refusal ("Ouvre d'abord cette année"). */
async function loadPair(db: Db, targetFacultyId: string, sourceFacultyId: string, studyYearId: string) {
  const [source, target] = await Promise.all([loadYear(db, sourceFacultyId, studyYearId), loadYear(db, targetFacultyId, studyYearId)]);
  if (!source) throw new AdminError("Ce niveau n'est pas ouvert dans la faculté source.");
  if (!target) throw new AdminError(`Ouvre d'abord ${source.studyYear.name} dans cette faculté.`);
  return { source, target };
}

function assertDifferent(targetFacultyId: string, sourceFacultyId: string) {
  if (targetFacultyId === sourceFacultyId) throw new AdminError("Choisis une autre faculté que celle-ci.");
}

/** Step 2: the preview per level, computed from the real rows. */
export async function planCopyStructure(targetFacultyId: string, sourceFacultyId: string, studyYearIds: readonly string[]): Promise<CopyLevelPreview[]> {
  assertDifferent(targetFacultyId, sourceFacultyId);
  return Promise.all(
    [...new Set(studyYearIds)].map(async (studyYearId) => {
      const { source, target } = await loadPair(prisma, targetFacultyId, sourceFacultyId, studyYearId);
      return { studyYearId, name: target.studyYear.name, plan: planCopy(asSource(source), asTarget(target)) };
    }),
  );
}

const nextOrder = (rows: readonly { sortOrder: number }[]) => rows.reduce((max, r) => Math.max(max, r.sortOrder + 1), 0);

/** Applies one level's plan inside its transaction: new modules after the existing ones, missing courses at the end. */
async function applyPlan(tx: Prisma.TransactionClient, target: LoadedYear, plan: LevelPlan): Promise<void> {
  const newModules = plan.modules.filter((m) => m.status === "new");
  if (newModules.length > 0) {
    const start = nextOrder(target.modules);
    const created = await tx.module.createManyAndReturn({
      data: newModules.map((m, i) => ({ facultyYearId: target.id, name: m.name, sortOrder: start + i })),
      select: { id: true, name: true },
    });
    const idOf = new Map(created.map((m) => [m.name, m.id]));
    const courses = newModules.flatMap((m) => m.courses.map((name, i) => ({ moduleId: idOf.get(m.name)!, name, sortOrder: i })));
    if (courses.length > 0) await tx.course.createMany({ data: courses });
  }
  for (const m of plan.modules) {
    if (m.status !== "added") continue;
    const start = nextOrder(target.modules.find((t) => t.id === m.targetModuleId)?.courses ?? []);
    await tx.course.createMany({ data: m.courses.map((name, i) => ({ moduleId: m.targetModuleId, name, sortOrder: start + i })) });
  }
}

/**
 * Step 3: one transaction per level, each planned again from the rows it reads (a second
 * run adds nothing), with one `faculty_year` audit row `{ copiedFrom, modules, courses }`.
 */
export async function copyStructure(
  actorId: string,
  targetFacultyId: string,
  sourceFacultyId: string,
  studyYearIds: readonly string[],
): Promise<CopyResult> {
  assertDifferent(targetFacultyId, sourceFacultyId);
  const total: CopyResult = { modules: 0, courses: 0 };
  for (const studyYearId of new Set(studyYearIds)) {
    const done = await prisma.$transaction(async (tx) => {
      const { source, target } = await loadPair(tx, targetFacultyId, sourceFacultyId, studyYearId);
      const plan = planCopy(asSource(source), asTarget(target));
      if (plan.newModules === 0 && plan.newCourses === 0) return { modules: 0, courses: 0 };
      await applyPlan(tx, target, plan);
      const counts = { modules: plan.newModules, courses: plan.newCourses };
      await writeAudit(tx, {
        actorId,
        action: "UPDATE",
        entityType: "faculty_year",
        entityId: target.id,
        facultyId: targetFacultyId,
        after: { copiedFrom: source.id, sourceFacultyId, ...counts },
      });
      return counts;
    }, TX);
    total.modules += done.modules;
    total.courses += done.courses;
  }
  return total;
}
