import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { moveItem, type MoveDirection, type Ordered } from "@/lib/admin/reorder";
import type { SourceFilter, SourceSort } from "@/lib/admin/structure-tabs";
import { pageWindow, type TableState } from "@/lib/admin/table-url";
import { prisma } from "@/lib/prisma";
import { SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";
import type { SourceFields, StudyYearFields } from "@/lib/validations/admin/structure";
import { writeAudit } from "@/server/audit";
import type { AdminSourcePage, AdminStudyYear } from "@/types/admin-structure";

type Tx = Prisma.TransactionClient;

export const CHANGED_MEANWHILE = "Modifié par quelqu'un d'autre entre-temps. Recharge la page.";

// ------------------------------------------------------------
// Study years
// ------------------------------------------------------------

export async function listStudyYearsAdmin(now: Date = new Date()): Promise<AdminStudyYear[]> {
  const [years, subscribers] = await Promise.all([
    prisma.studyYear.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        sortOrder: true,
        priceDzd: true,
        unlocksAllYears: true,
        isActive: true,
        _count: { select: { modules: true } },
      },
    }),
    prisma.$queryRaw<{ studyYearId: string; count: number }[]>`
      SELECT study_year_id AS "studyYearId", COUNT(DISTINCT user_id)::int AS "count"
      FROM subscriptions
      WHERE starts_at <= ${now} AND expires_at > ${now}
      GROUP BY study_year_id`,
  ]);
  const byYear = new Map(subscribers.map((s) => [s.studyYearId, s.count]));
  return years.map(({ _count, ...y }) => ({ ...y, modulesCount: _count.modules, activeSubscribers: byYear.get(y.id) ?? 0 }));
}

const YEAR_AUDIT_SELECT = { name: true, priceDzd: true, isActive: true, sortOrder: true } as const;

async function yearSnapshot(tx: Tx, id: string) {
  const year = await tx.studyYear.findUnique({ where: { id }, select: YEAR_AUDIT_SELECT });
  if (!year) throw new AdminError("Cette année n'existe plus.");
  return year;
}

/** Name, price and visibility. Refused when the row no longer has the values the form loaded. */
export async function updateStudyYear(
  actorId: string,
  id: string,
  values: StudyYearFields,
  expected: StudyYearFields,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await yearSnapshot(tx, id);
    const claimed = await tx.studyYear.updateMany({ where: { id, ...expected }, data: values });
    if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "study_year", entityId: id, before, after: { ...before, ...values } });
  }).catch(rethrowUnique("Une année porte déjà ce nom."));
}

/** Show / hide a year (hidden: no longer offered; current subscribers keep their access). */
export async function setStudyYearActive(actorId: string, id: string, isActive: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await yearSnapshot(tx, id);
    if (before.isActive === isActive) return;
    await tx.studyYear.update({ where: { id }, data: { isActive }, select: { id: true } });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "study_year", entityId: id, before, after: { ...before, isActive } });
  });
}

export async function moveStudyYear(actorId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const list = await tx.studyYear.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "study_year", actorId, (rowId, sortOrder) =>
      tx.studyYear.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  });
}

// ------------------------------------------------------------
// Sources
// ------------------------------------------------------------

const SOURCE_ORDER_BY: Record<SourceSort, Prisma.SourceOrderByWithRelationInput[]> = {
  order: [{ sortOrder: "asc" }, { name: "asc" }],
  name: [{ name: "asc" }],
  exams: [{ exams: { _count: "desc" } }, { name: "asc" }],
};

export async function listSourcesAdmin(state: TableState<SourceSort, SourceFilter>): Promise<AdminSourcePage> {
  const where: Prisma.SourceWhereInput = {
    ...(state.q ? { name: { contains: state.q, mode: "insensitive" } } : {}),
    ...(state.filters.kind.length > 0 ? { kind: { in: state.filters.kind as SourceKind[] } } : {}),
  };
  const [total, byKind] = await Promise.all([
    prisma.source.count({ where }),
    prisma.source.groupBy({ by: ["kind"], _count: { _all: true } }),
  ]);
  const window = pageWindow(total, state.page, state.size);
  const sources = await prisma.source.findMany({
    where,
    orderBy: SOURCE_ORDER_BY[state.sort],
    skip: window.skip,
    take: window.take,
    select: { id: true, name: true, kind: true, sortOrder: true, _count: { select: { exams: true } } },
  });
  const kindCounts = Object.fromEntries(SOURCE_KINDS.map((k) => [k, 0])) as Record<SourceKind, number>;
  for (const group of byKind) kindCounts[group.kind] = group._count._all;
  return {
    rows: sources.map(({ _count, ...s }) => ({ ...s, examsCount: _count.exams })),
    total,
    kindCounts,
    window,
  };
}

const SOURCE_AUDIT_SELECT = { name: true, kind: true, sortOrder: true } as const;

async function assertSourceNameFree(tx: Tx, name: string, exceptId?: string): Promise<void> {
  const taken = await tx.source.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (taken) throw new AdminError("Une source porte déjà ce nom.");
}

export async function createSource(actorId: string, values: SourceFields): Promise<{ id: string }> {
  return prisma
    .$transaction(async (tx) => {
      await assertSourceNameFree(tx, values.name);
      const created = await tx.source.create({ data: values, select: { id: true } });
      await writeAudit(tx, { actorId, action: "CREATE", entityType: "source", entityId: created.id, after: values });
      return created;
    })
    .catch(rethrowUnique("Une source porte déjà ce nom."));
}

export async function updateSource(actorId: string, id: string, values: SourceFields, expected: SourceFields): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      const before = await tx.source.findUnique({ where: { id }, select: SOURCE_AUDIT_SELECT });
      if (!before) throw new AdminError("Cette source n'existe plus.");
      await assertSourceNameFree(tx, values.name, id);
      const claimed = await tx.source.updateMany({ where: { id, ...expected }, data: values });
      if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "source", entityId: id, before, after: values });
    })
    .catch(rethrowUnique("Une source porte déjà ce nom."));
}

export type DeleteSourceResult = { ok: true } | { ok: false; examsCount: number };

/**
 * Only a source no exam uses. Its `SessionSource` rows (the source-kind filter
 * remembered by students' sessions) go with it: a source without exams never
 * gave a question to any session.
 */
export async function deleteSource(actorId: string, id: string): Promise<DeleteSourceResult> {
  return prisma.$transaction(async (tx) => {
    const source = await tx.source.findUnique({
      where: { id },
      select: { ...SOURCE_AUDIT_SELECT, _count: { select: { exams: true } } },
    });
    if (!source) throw new AdminError("Cette source n'existe plus.");
    if (source._count.exams > 0) return { ok: false, examsCount: source._count.exams };
    const before = { name: source.name, kind: source.kind, sortOrder: source.sortOrder };
    await tx.sessionSource.deleteMany({ where: { sourceId: id } });
    await tx.source.delete({ where: { id }, select: { id: true } });
    await writeAudit(tx, { actorId, action: "DELETE", entityType: "source", entityId: id, before });
    return { ok: true };
  });
}

export async function moveSource(actorId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const list = await tx.source.findMany({ orderBy: SOURCE_ORDER_BY.order, select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "source", actorId, (rowId, sortOrder) =>
      tx.source.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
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
