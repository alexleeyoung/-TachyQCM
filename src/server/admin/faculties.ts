import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { shapeFacultyCards } from "@/lib/admin/faculty-cards";
import type { MoveDirection } from "@/lib/admin/reorder";
import { prisma } from "@/lib/prisma";
import type { FacultyYearFields, LevelFields } from "@/lib/validations/admin/structure";
import { applyMoves, CHANGED_MEANWHILE, rethrowUnique } from "@/server/admin/structure";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { writeAudit } from "@/server/audit";
import type {
  AdminFacultyYearRow,
  AdminLevel,
  FacultyCardRow,
  FacultyCardsData,
  FacultyYearUsage,
} from "@/types/admin-faculties";

/** Interactive transactions of this file: the default 5 s is too short on a slow network. */
const TX = { timeout: 15_000 };

// (The faculty of an admin URL is resolved in `resolve-faculty.ts`: it needs Next,
// and this file stays importable from the check scripts.)

// ------------------------------------------------------------
// `/admin`: one card per faculty, in one query
// ------------------------------------------------------------

/** Every faculty with its opened levels and counts: one grouped query, never one per card. */
export async function getFacultyCards(now: Date = new Date()): Promise<FacultyCardsData> {
  const rows = await prisma.$queryRaw<FacultyCardRow[]>`
    SELECT f.id, f.slug, f.name, f.full_name AS "fullName", f.code, f.color, f.emblem_key AS "emblemKey",
           f.is_active AS "isActive", f.sort_order AS "sortOrder",
           COALESCE((
             SELECT json_agg(json_build_object('slug', y.slug, 'name', y.name, 'unlocksAllYears', y.unlocks_all_years, 'isActive', fy.is_active)
                             ORDER BY y.sort_order, y.name)
             FROM faculty_years fy JOIN study_years y ON y.id = fy.study_year_id
             WHERE fy.faculty_id = f.id
           ), '[]'::json) AS "levels",
           COALESCE(q.published, 0)::int AS "published",
           COALESCE(q.drafts, 0)::int AS "drafts",
           (SELECT COUNT(DISTINCT s.user_id) FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
             WHERE fy.faculty_id = f.id AND s.starts_at <= ${now} AND s.expires_at > ${now})::int AS "activeSubscribers",
           (SELECT COUNT(*) FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
             WHERE fy.faculty_id = f.id AND p.status = 'PENDING')::int AS "pendingReceipts",
           (SELECT COUNT(*) FROM faculty_interests i WHERE i.faculty_id = f.id AND i.notified_at IS NULL)::int AS "interested"
    FROM faculties f
    LEFT JOIN LATERAL (
      SELECT COUNT(*) FILTER (WHERE qq.status = 'PUBLISHED') AS published,
             COUNT(*) FILTER (WHERE qq.status = 'DRAFT') AS drafts
      FROM questions qq
      JOIN exams e ON e.id = qq.exam_id
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      WHERE fy.faculty_id = f.id AND qq.deleted_at IS NULL
    ) q ON true
    ORDER BY f.sort_order, f.name`;
  return shapeFacultyCards(rows);
}

// ------------------------------------------------------------
// "Années" tab: the levels of one faculty
// ------------------------------------------------------------

/** Every global level in order, with this faculty's year when it is opened. */
export async function listFacultyYearsAdmin(facultyId: string, now: Date = new Date()): Promise<AdminFacultyYearRow[]> {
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
          select: {
            id: true,
            priceDzd: true,
            promoPriceDzd: true,
            promoEndsAt: true,
            isActive: true,
            _count: { select: { modules: true } },
          },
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
  return levels.map(({ facultyYears, ...level }) => {
    const fy = facultyYears[0];
    return {
      level,
      year: fy
        ? {
            id: fy.id,
            priceDzd: fy.priceDzd,
            promoPriceDzd: fy.promoPriceDzd,
            promoEndsAt: fy.promoEndsAt?.toISOString() ?? null,
            isActive: fy.isActive,
            modulesCount: fy._count.modules,
            activeSubscribers: byYear.get(fy.id) ?? 0,
          }
        : null,
    };
  });
}

/** The database's own check on the launch price, as a French message. */
function rethrowPromoCheck(error: unknown): never {
  const text = error instanceof Error ? `${error.message} ${JSON.stringify((error as { meta?: unknown }).meta ?? "")}` : "";
  if (text.includes("faculty_years_promo_check")) {
    throw new AdminError("Le prix de lancement doit être inférieur au prix, avec une date de fin.");
  }
  throw error;
}

/** Opens a level in a faculty (the faculty year students buy). A second open fails on the unique key. */
export async function openFacultyYear(
  actorId: string,
  facultyId: string,
  studyYearId: string,
  values: FacultyYearFields,
): Promise<{ id: string }> {
  try {
    return await prisma.$transaction(async (tx) => {
      const data = { facultyId, studyYearId, ...values };
      const created = await tx.facultyYear.create({ data, select: { id: true } });
      await writeAudit(tx, { actorId, action: "CREATE", entityType: "faculty_year", entityId: created.id, after: data });
      return created;
    }, TX);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new AdminError("Cette année est déjà ouverte.");
      if (error.code === "P2003") throw new AdminError("Ce niveau n'existe plus. Recharge la page.");
    }
    return rethrowPromoCheck(error);
  }
}

async function findFacultyYear(tx: Prisma.TransactionClient, facultyId: string, id: string) {
  const year = await tx.facultyYear.findFirst({
    where: { id, facultyId },
    select: { priceDzd: true, promoPriceDzd: true, promoEndsAt: true, isActive: true },
  });
  if (!year) throw new AdminError(NOT_IN_FACULTY);
  return year;
}

/** Price, launch price and visibility. Refused when the row no longer has the values the form loaded. */
export async function updateFacultyYear(
  actorId: string,
  facultyId: string,
  id: string,
  values: FacultyYearFields,
  expected: FacultyYearFields,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const before = await findFacultyYear(tx, facultyId, id);
      const claimed = await tx.facultyYear.updateMany({ where: { id, facultyId, ...expected }, data: values });
      if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty_year", entityId: id, before, after: values });
    }, TX);
  } catch (error) {
    rethrowPromoCheck(error);
  }
}

/** Show / hide a year in this faculty (hidden: no longer offered; current subscribers keep their access). */
export async function setFacultyYearActive(actorId: string, facultyId: string, id: string, isActive: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await findFacultyYear(tx, facultyId, id);
    if (before.isActive === isActive) return;
    await tx.facultyYear.update({ where: { id }, data: { isActive }, select: { id: true } });
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType: "faculty_year",
      entityId: id,
      before: { isActive: before.isActive },
      after: { isActive },
    });
  }, TX);
}

export type DeleteFacultyYearResult = { ok: true } | ({ ok: false } & FacultyYearUsage);

/** Only an empty year: no module, subscription, code, payment, receipt or session points to it. */
export async function deleteFacultyYear(actorId: string, facultyId: string, id: string): Promise<DeleteFacultyYearResult> {
  try {
    return await prisma.$transaction(async (tx): Promise<DeleteFacultyYearResult> => {
      const year = await tx.facultyYear.findFirst({
        where: { id, facultyId },
        select: {
          studyYearId: true,
          priceDzd: true,
          promoPriceDzd: true,
          promoEndsAt: true,
          isActive: true,
          _count: {
            select: { modules: true, subscriptions: true, approvalCodes: true, payments: true, paymentProofs: true, studySessions: true },
          },
        },
      });
      if (!year) throw new AdminError(NOT_IN_FACULTY);
      const { _count: c, ...before } = year;
      const usage: FacultyYearUsage = {
        modules: c.modules,
        subscriptions: c.subscriptions,
        codes: c.approvalCodes,
        payments: c.payments,
        receipts: c.paymentProofs,
        sessions: c.studySessions,
      };
      if (Object.values(usage).some((count) => count > 0)) return { ok: false, ...usage };
      await tx.facultyYear.delete({ where: { id }, select: { id: true } });
      await writeAudit(tx, { actorId, action: "DELETE", entityType: "faculty_year", entityId: id, before: { facultyId, ...before } });
      return { ok: true };
    }, TX);
  } catch (error) {
    // Something was attached between the count and the delete: the foreign keys refuse it
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AdminError("Cette année n'est plus vide. Recharge la page.");
    }
    throw error;
  }
}

// ------------------------------------------------------------
// "Niveaux" tab: the global levels
// ------------------------------------------------------------

export async function listLevelsAdmin(): Promise<AdminLevel[]> {
  const levels = await prisma.studyYear.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, sortOrder: true, unlocksAllYears: true, _count: { select: { facultyYears: true } } },
  });
  return levels.map(({ _count, ...level }) => ({ ...level, facultiesCount: _count.facultyYears }));
}

/** Name and slug of a level (shared by every faculty). Refused when they changed meanwhile. */
export async function updateLevel(actorId: string, id: string, values: LevelFields, expected: LevelFields): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      const claimed = await tx.studyYear.updateMany({ where: { id, name: expected.name, slug: expected.slug }, data: values });
      if (claimed.count !== 1) throw new AdminError(CHANGED_MEANWHILE);
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "study_year", entityId: id, before: expected, after: values });
    }, TX)
    .catch(rethrowUnique("Un niveau porte déjà ce nom ou ce slug."));
}

/** Order of the levels (shared by every faculty). */
export async function moveStudyYear(actorId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const list = await tx.studyYear.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "study_year", actorId, (rowId, sortOrder) =>
      tx.studyYear.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  }, TX);
}
