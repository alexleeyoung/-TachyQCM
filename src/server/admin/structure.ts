import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { moveItem, type MoveDirection, type Ordered } from "@/lib/admin/reorder";
import { prisma } from "@/lib/prisma";
import type { StudyYearFields } from "@/lib/validations/admin/structure";
import { writeAudit } from "@/server/audit";
import type { AdminStudyYear } from "@/types/admin-structure";

type Tx = Prisma.TransactionClient;

export const CHANGED_MEANWHILE = "Modifié par quelqu'un d'autre entre-temps. Recharge la page.";

// ------------------------------------------------------------
// Study years of one faculty. A row is a level (name, slug, order: global) with
// that faculty's price and visibility (FacultyYear). `id` is the level's id.
// Faculty management and years per faculty come in faculty-space part 4.
// ------------------------------------------------------------

export async function listStudyYearsAdmin(facultyId: string, now: Date = new Date()): Promise<AdminStudyYear[]> {
  const [levels, subscribers] = await Promise.all([
    prisma.studyYear.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        sortOrder: true,
        unlocksAllYears: true,
        facultyYears: {
          where: { facultyId },
          select: { id: true, priceDzd: true, isActive: true, _count: { select: { modules: true } } },
        },
      },
    }),
    prisma.$queryRaw<{ facultyYearId: string; count: number }[]>`
      SELECT s.faculty_year_id AS "facultyYearId", COUNT(DISTINCT s.user_id)::int AS "count"
      FROM subscriptions s
      JOIN faculty_years fy ON fy.id = s.faculty_year_id
      WHERE fy.faculty_id = ${facultyId} AND s.starts_at <= ${now} AND s.expires_at > ${now}
      GROUP BY s.faculty_year_id`,
  ]);
  const byYear = new Map(subscribers.map((s) => [s.facultyYearId, s.count]));
  // Levels this faculty doesn't offer yet are left out (they get a faculty year in part 4)
  return levels.flatMap(({ facultyYears, ...level }) => {
    const fy = facultyYears[0];
    if (!fy) return [];
    return [
      {
        ...level,
        priceDzd: fy.priceDzd,
        isActive: fy.isActive,
        modulesCount: fy._count.modules,
        activeSubscribers: byYear.get(fy.id) ?? 0,
      },
    ];
  });
}

async function yearSnapshot(tx: Tx, facultyId: string, studyYearId: string) {
  const fy = await tx.facultyYear.findUnique({
    where: { facultyId_studyYearId: { facultyId, studyYearId } },
    select: { id: true, priceDzd: true, isActive: true, studyYear: { select: { name: true, sortOrder: true } } },
  });
  if (!fy) throw new AdminError("Cette année n'existe plus.");
  return {
    facultyYearId: fy.id,
    before: { name: fy.studyYear.name, priceDzd: fy.priceDzd, isActive: fy.isActive, sortOrder: fy.studyYear.sortOrder },
  };
}

/** Name (level), price and visibility (faculty year). Refused when the rows no longer have the values the form loaded. */
export async function updateStudyYear(
  actorId: string,
  facultyId: string,
  id: string,
  values: StudyYearFields,
  expected: StudyYearFields,
): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      const { facultyYearId, before } = await yearSnapshot(tx, facultyId, id);
      const level = await tx.studyYear.updateMany({ where: { id, name: expected.name }, data: { name: values.name } });
      const year = await tx.facultyYear.updateMany({
        where: { id: facultyYearId, priceDzd: expected.priceDzd, isActive: expected.isActive },
        data: { priceDzd: values.priceDzd, isActive: values.isActive },
      });
      if (level.count !== 1 || year.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, {
        actorId,
        action: "UPDATE",
        entityType: "faculty_year",
        entityId: facultyYearId,
        before,
        after: { ...before, ...values },
      });
    })
    .catch(rethrowUnique("Une année porte déjà ce nom."));
}

/** Show / hide a year in this faculty (hidden: no longer offered; current subscribers keep their access). */
export async function setStudyYearActive(actorId: string, facultyId: string, id: string, isActive: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { facultyYearId, before } = await yearSnapshot(tx, facultyId, id);
    if (before.isActive === isActive) return;
    await tx.facultyYear.update({ where: { id: facultyYearId }, data: { isActive }, select: { id: true } });
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType: "faculty_year",
      entityId: facultyYearId,
      before,
      after: { ...before, isActive },
    });
  });
}

/** Order of the levels (shared by every faculty). */
export async function moveStudyYear(actorId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const list = await tx.studyYear.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "study_year", actorId, (rowId, sortOrder) =>
      tx.studyYear.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  });
}

// ------------------------------------------------------------
// Shared
// ------------------------------------------------------------

/** Order computed on the server from the real rows (never from the client's list), one audit row per moved row. */
export async function applyMoves(
  tx: Tx,
  list: Ordered[],
  id: string,
  direction: MoveDirection,
  entityType: string,
  actorId: string,
  update: (id: string, sortOrder: number) => Promise<unknown>,
): Promise<void> {
  if (!list.some((row) => row.id === id)) throw new AdminError("Élément introuvable.");
  const before = new Map(list.map((row) => [row.id, row.sortOrder]));
  for (const change of moveItem(list, id, direction)) {
    await update(change.id, change.sortOrder);
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType,
      entityId: change.id,
      before: { sortOrder: before.get(change.id)! },
      after: { sortOrder: change.sortOrder },
    });
  }
}

export function rethrowUnique(message: string) {
  return (error: unknown): never => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AdminError(message);
    throw error;
  };
}
