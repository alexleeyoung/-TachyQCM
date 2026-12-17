import "server-only";

import { createHash } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import {
  canDeleteFaculty,
  checkEmblemBytes,
  EMBLEM_ERRORS,
  emblemKeyFor,
  interestsCsv,
  isSlugLocked,
  maskEmail,
  NOTIFY_BATCH,
  notifyBlockReason,
  type FacultyUsage,
} from "@/lib/admin/faculties";
import { parseCardLevels, shapeFacultyCards } from "@/lib/admin/faculty-cards";
import type { MoveDirection } from "@/lib/admin/reorder";
import { levelsSummary } from "@/lib/faculty/labels";
import { currentPrice } from "@/lib/faculty/price";
import { prisma } from "@/lib/prisma";
import { deletePublicObject, isPublicStorageConfigured, putPublicObject } from "@/lib/r2";
import type { FacultyEdit, FacultyFields } from "@/lib/validations/admin/faculties";
import type { FacultyYearFields, LevelFields } from "@/lib/validations/admin/structure";
import { applyMoves, CHANGED_MEANWHILE, rethrowUnique } from "@/server/admin/structure";
import { NOT_IN_FACULTY } from "@/server/admin/scope";
import { writeAudit } from "@/server/audit";
import { sendFacultyOpenEmail } from "@/server/email";
import type {
  AdminFacultyRow,
  AdminFacultyYearRow,
  AdminLevel,
  FacultyCardRow,
  FacultyCardsData,
  FacultyInterests,
  FacultyStaffMember,
  FacultyYearUsage,
  LevelPrice,
  NotifyResult,
} from "@/types/admin-faculties";
import type { FacultyRef } from "@/types/faculty";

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
             WHERE fy.faculty_id = f.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL')::int AS "activeSubscribers",
           (SELECT COUNT(*) FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id
             WHERE fy.faculty_id = f.id AND p.status = 'PENDING')::int AS "pendingReceipts",
           (SELECT COUNT(*) FROM faculty_interests i WHERE i.faculty_id = f.id AND i.notified_at IS NULL)::int AS "interested",
           COALESCE(q.open_reports, 0)::int AS "openReports",
           COALESCE(q.wrong_reports, 0)::int AS "wrongAnswerReports"
    FROM faculties f
    LEFT JOIN LATERAL (
      SELECT COUNT(*) FILTER (WHERE qq.status = 'PUBLISHED') AS published,
             COUNT(*) FILTER (WHERE qq.status = 'DRAFT') AS drafts,
             SUM((SELECT COUNT(*) FROM question_reports r WHERE r.question_id = qq.id AND r.status = 'OPEN')) AS open_reports,
             SUM((SELECT COUNT(*) FROM question_reports r WHERE r.question_id = qq.id AND r.status = 'OPEN' AND r.reason = 'WRONG_ANSWER')) AS wrong_reports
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
// "Facultés" tab and faculty page (part 4.2)
// ------------------------------------------------------------

interface FacultyRowRaw extends FacultyRef {
  isActive: boolean;
  sortOrder: number;
  levels: unknown;
  activeSubscribers: number;
  modules: number;
  subscriptions: number;
  codes: number;
  payments: number;
  receipts: number;
  sessions: number;
  pendingInterests: number;
}

/** Every faculty (hidden ones included) with what ties it to students: one query. */
export async function listFacultiesAdmin(now: Date = new Date()): Promise<AdminFacultyRow[]> {
  const rows = await prisma.$queryRaw<FacultyRowRaw[]>`
    SELECT f.id, f.slug, f.name, f.full_name AS "fullName", f.code, f.color, f.emblem_key AS "emblemKey",
           f.is_active AS "isActive", f.sort_order AS "sortOrder",
           COALESCE((
             SELECT json_agg(json_build_object('slug', y.slug, 'name', y.name, 'unlocksAllYears', y.unlocks_all_years, 'isActive', fy.is_active)
                             ORDER BY y.sort_order, y.name)
             FROM faculty_years fy JOIN study_years y ON y.id = fy.study_year_id
             WHERE fy.faculty_id = f.id
           ), '[]'::json) AS "levels",
           (SELECT COUNT(DISTINCT s.user_id) FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id
             WHERE fy.faculty_id = f.id AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL')::int AS "activeSubscribers",
           (SELECT COUNT(*) FROM modules m JOIN faculty_years fy ON fy.id = m.faculty_year_id WHERE fy.faculty_id = f.id)::int AS "modules",
           (SELECT COUNT(*) FROM subscriptions s JOIN faculty_years fy ON fy.id = s.faculty_year_id WHERE fy.faculty_id = f.id)::int AS "subscriptions",
           (SELECT COUNT(*) FROM approval_codes c JOIN faculty_years fy ON fy.id = c.faculty_year_id WHERE fy.faculty_id = f.id)::int AS "codes",
           (SELECT COUNT(*) FROM payments p JOIN faculty_years fy ON fy.id = p.faculty_year_id WHERE fy.faculty_id = f.id)::int AS "payments",
           (SELECT COUNT(*) FROM payment_proofs p JOIN faculty_years fy ON fy.id = p.faculty_year_id WHERE fy.faculty_id = f.id)::int AS "receipts",
           (SELECT COUNT(*) FROM study_sessions ss JOIN faculty_years fy ON fy.id = ss.faculty_year_id WHERE fy.faculty_id = f.id)::int AS "sessions",
           (SELECT COUNT(*) FROM faculty_interests i WHERE i.faculty_id = f.id AND i.notified_at IS NULL)::int AS "pendingInterests"
    FROM faculties f
    ORDER BY f.sort_order, f.name`;
  return rows.map((r) => {
    const levels = parseCardLevels(r.levels);
    const open = levels.filter((l) => l.isActive);
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      fullName: r.fullName,
      code: r.code,
      color: r.color,
      emblemKey: r.emblemKey,
      isActive: r.isActive,
      sortOrder: r.sortOrder,
      levelsLabel: levelsSummary(open),
      openYears: open.length,
      activeSubscribers: Number(r.activeSubscribers),
      usage: {
        modules: Number(r.modules),
        subscriptions: Number(r.subscriptions),
        codes: Number(r.codes),
        payments: Number(r.payments),
        receipts: Number(r.receipts),
        sessions: Number(r.sessions),
      },
      pendingInterests: Number(r.pendingInterests),
    };
  });
}

/** One faculty of the list (faculty page), or null. */
export async function getFacultyAdminRow(id: string, now: Date = new Date()): Promise<AdminFacultyRow | null> {
  return (await listFacultiesAdmin(now)).find((f) => f.id === id) ?? null;
}

/** What ties a faculty to its years (A3 and the slug / code locks), counted inside a transaction. */
async function facultyUsage(tx: Prisma.TransactionClient, facultyId: string): Promise<FacultyUsage> {
  const inFaculty = { facultyYear: { facultyId } };
  const [modules, subscriptions, codes, payments, receipts, sessions] = await Promise.all([
    tx.module.count({ where: inFaculty }),
    tx.subscription.count({ where: inFaculty }),
    tx.approvalCode.count({ where: inFaculty }),
    tx.payment.count({ where: inFaculty }),
    tx.paymentProof.count({ where: inFaculty }),
    tx.studySession.count({ where: inFaculty }),
  ]);
  return { modules, subscriptions, codes, payments, receipts, sessions };
}

const FACULTY_EDIT_FIELDS = { name: true, slug: true, fullName: true, code: true, color: true, isActive: true } as const;
const FACULTY_FIELDS = { ...FACULTY_EDIT_FIELDS, emblemKey: true } as const;

/** Name (case-insensitive), slug and code must be free; the unique keys stay the safety net. */
async function assertFacultyFree(tx: Prisma.TransactionClient, values: FacultyFields, excludeId: string | null): Promise<void> {
  const others = await tx.faculty.findMany({
    where: {
      ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [{ name: { equals: values.name, mode: "insensitive" } }, { slug: values.slug }, { code: values.code }],
    },
    select: { name: true, slug: true, code: true },
  });
  if (others.some((o) => o.name.toLowerCase() === values.name.toLowerCase())) throw new AdminError("Une faculté porte déjà ce nom.");
  if (others.some((o) => o.slug === values.slug)) throw new AdminError("Ce slug est déjà pris.");
  if (others.some((o) => o.code === values.code)) throw new AdminError("Ce code est déjà pris.");
}

const FACULTY_TAKEN = "Une faculté porte déjà ce nom, ce slug ou ce code.";

export interface FacultyAvailability {
  nameTaken: boolean;
  slugTaken: boolean;
  codeTaken: boolean;
  /** Every code in use, for the next free suggestion. */
  takenCodes: string[];
}

/** Live "déjà pris" of the form (the save checks again). */
export async function checkFacultyAvailability(input: {
  excludeId: string | null;
  name: string;
  slug: string;
  code: string;
}): Promise<FacultyAvailability> {
  const rows = await prisma.faculty.findMany({
    where: input.excludeId ? { id: { not: input.excludeId } } : {},
    select: { name: true, slug: true, code: true },
  });
  const name = input.name.trim().toLowerCase();
  return {
    nameTaken: name !== "" && rows.some((r) => r.name.toLowerCase() === name),
    slugTaken: input.slug !== "" && rows.some((r) => r.slug === input.slug),
    codeTaken: input.code !== "" && rows.some((r) => r.code === input.code),
    takenCodes: rows.map((r) => r.code),
  };
}

/** A new faculty starts hidden ("Bientôt" on the picker), after the others. */
export async function createFaculty(actorId: string, values: FacultyFields): Promise<{ id: string; slug: string }> {
  return prisma
    .$transaction(async (tx) => {
      await assertFacultyFree(tx, values, null);
      const last = await tx.faculty.aggregate({ _max: { sortOrder: true } });
      const data = { ...values, isActive: false, sortOrder: (last._max.sortOrder ?? -1) + 1 };
      const created = await tx.faculty.create({ data, select: { id: true, slug: true } });
      await writeAudit(tx, { actorId, action: "CREATE", entityType: "faculty", entityId: created.id, facultyId: created.id, after: data });
      return created;
    }, TX)
    .catch(rethrowFacultyErrors);
}

/** The database's own checks, as French messages. */
function rethrowFacultyErrors(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AdminError(FACULTY_TAKEN);
  const text = error instanceof Error ? `${error.message} ${JSON.stringify((error as { meta?: unknown }).meta ?? "")}` : "";
  if (text.includes("faculties_code_check")) throw new AdminError("Le code doit faire 3 lettres majuscules.");
  throw error;
}

export type FacultyExpected = Omit<FacultyEdit, "color"> & { color: string };

/**
 * Identity and visibility. Refused when the row changed since the form loaded it; the
 * slug only while no year has content, subscriptions or codes; the code only while no
 * approval code carries it (printed codes).
 */
export async function updateFaculty(actorId: string, id: string, values: FacultyEdit, expected: FacultyExpected): Promise<{ slug: string }> {
  return prisma
    .$transaction(async (tx) => {
      const before = await tx.faculty.findUnique({ where: { id }, select: FACULTY_EDIT_FIELDS });
      if (!before) throw new AdminError("Faculté introuvable.");
      const unchanged = (Object.keys(expected) as (keyof FacultyExpected)[]).every((k) => before[k] === expected[k]);
      if (!unchanged) throw new AdminError(CHANGED_MEANWHILE);

      if (values.slug !== before.slug || values.code !== before.code) {
        const usage = await facultyUsage(tx, id);
        if (values.slug !== before.slug && isSlugLocked(usage)) {
          throw new AdminError("Le slug ne peut plus changer : la faculté a du contenu, des abonnés ou des codes.");
        }
        if (values.code !== before.code && usage.codes > 0) {
          throw new AdminError("Le code ne peut plus changer : des codes d'activation l'utilisent déjà.");
        }
      }
      await assertFacultyFree(tx, values, id);
      await tx.faculty.update({ where: { id }, data: values, select: { id: true } });
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: id, facultyId: id, before, after: values });
      return { slug: values.slug };
    }, TX)
    .catch(rethrowFacultyErrors);
}

/** Show / hide (A8: subscribers keep their pages; picker, landing, sitemap and purchases hide it). */
export async function setFacultyActive(actorId: string, id: string, isActive: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await tx.faculty.findUnique({ where: { id }, select: { isActive: true } });
    if (!before) throw new AdminError("Faculté introuvable.");
    if (before.isActive === isActive) return;
    await tx.faculty.update({ where: { id }, data: { isActive }, select: { id: true } });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: id, facultyId: id, before, after: { isActive } });
  }, TX);
}

/** Order of the faculties (picker, cards, admin list). */
export async function moveFaculty(actorId: string, id: string, direction: MoveDirection): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const list = await tx.faculty.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, sortOrder: true } });
    await applyMoves(tx, list, id, direction, "faculty", actorId, null, (rowId, sortOrder) =>
      tx.faculty.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  }, TX);
}

export type DeleteFacultyResult = { ok: true } | ({ ok: false } & FacultyUsage);

/**
 * Decision A3: only a faculty whose years have no content, subscription, code, payment,
 * receipt or session. Its empty years go in the same transaction; visits, interests and
 * staff rows cascade; `User.lastFacultyId` is set to null. The emblem object is deleted after.
 */
export async function deleteFaculty(actorId: string, id: string): Promise<DeleteFacultyResult> {
  let emblemKey: string | null = null;
  try {
    const result = await prisma.$transaction(async (tx): Promise<DeleteFacultyResult> => {
      const before = await tx.faculty.findUnique({ where: { id }, select: FACULTY_FIELDS });
      if (!before) throw new AdminError("Faculté introuvable.");
      const usage = await facultyUsage(tx, id);
      if (!canDeleteFaculty(usage)) return { ok: false, ...usage };
      const years = await tx.facultyYear.deleteMany({ where: { facultyId: id } });
      await tx.faculty.delete({ where: { id }, select: { id: true } });
      await writeAudit(tx, { actorId, action: "DELETE", entityType: "faculty", entityId: id, facultyId: id, before: { ...before, years: years.count } });
      emblemKey = before.emblemKey;
      return { ok: true };
    }, TX);
    if (result.ok && emblemKey) await deletePublicObject(emblemKey).catch((e) => console.error("[faculty] emblem delete failed", e));
    return result;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AdminError("Cette faculté n'est plus vide. Recharge la page.");
    }
    throw error;
  }
}

// Emblem -----------------------------------------------------------------

export type SetEmblemResult = { ok: true; emblemKey: string } | { ok: false; error: string };

/**
 * Checks the bytes (size, real PNG / WebP type, square), uploads under a content-addressed
 * key, saves it, then deletes the previous object (never before the new key is saved).
 */
export async function setFacultyEmblem(actorId: string, id: string, bytes: Uint8Array): Promise<SetEmblemResult> {
  if (!isPublicStorageConfigured()) return { ok: false, error: "Envoi d'images indisponible (stockage public non configuré)." };
  const check = checkEmblemBytes(bytes);
  if (!check.ok) return { ok: false, error: EMBLEM_ERRORS[check.problem] };

  const faculty = await prisma.faculty.findUnique({ where: { id }, select: { emblemKey: true } });
  if (!faculty) throw new AdminError("Faculté introuvable.");
  const key = emblemKeyFor(id, createHash("sha256").update(bytes).digest("hex"), check.type.ext);
  if (key === faculty.emblemKey) return { ok: true, emblemKey: key };

  await putPublicObject(key, bytes, check.type.mime);
  let previous: string | null;
  try {
    previous = await prisma.$transaction(async (tx) => {
      const before = await tx.faculty.findUnique({ where: { id }, select: { emblemKey: true } });
      if (!before) throw new AdminError("Faculté introuvable.");
      await tx.faculty.update({ where: { id }, data: { emblemKey: key }, select: { id: true } });
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: id, facultyId: id, before, after: { emblemKey: key } });
      return before.emblemKey;
    }, TX);
  } catch (error) {
    await deletePublicObject(key).catch(() => undefined);
    throw error;
  }
  if (previous && previous !== key) await deletePublicObject(previous).catch((e) => console.error("[faculty] old emblem delete failed", e));
  return { ok: true, emblemKey: key };
}

/** "Retirer": the monogram comes back, the object is deleted. */
export async function removeFacultyEmblem(actorId: string, id: string): Promise<void> {
  const previous = await prisma.$transaction(async (tx) => {
    const before = await tx.faculty.findUnique({ where: { id }, select: { emblemKey: true } });
    if (!before) throw new AdminError("Faculté introuvable.");
    if (!before.emblemKey) return null;
    await tx.faculty.update({ where: { id }, data: { emblemKey: null }, select: { id: true } });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: id, facultyId: id, before, after: { emblemKey: null } });
    return before.emblemKey;
  }, TX);
  if (previous && isPublicStorageConfigured()) {
    await deletePublicObject(previous).catch((e) => console.error("[faculty] emblem delete failed", e));
  }
}

// Team: sub admins assigned to the faculty (E1) ---------------------------

/** The faculty's sub admins with their own drafts / published questions in it, one query. */
export async function listFacultyStaff(facultyId: string): Promise<FacultyStaffMember[]> {
  const rows = await prisma.$queryRaw<(Omit<FacultyStaffMember, "assignedAt"> & { assignedAt: Date })[]>`
    SELECT u.id, u.name, u.email, sf.created_at AS "assignedAt",
           COUNT(q.id) FILTER (WHERE q.status = 'DRAFT')::int AS "drafts",
           COUNT(q.id) FILTER (WHERE q.status = 'PUBLISHED')::int AS "published"
    FROM staff_faculties sf
    JOIN users u ON u.id = sf.user_id
    LEFT JOIN questions q ON q.created_by_id = u.id AND q.deleted_at IS NULL
      AND q.exam_id IN (SELECT e.id FROM exams e JOIN modules m ON m.id = e.module_id
                        JOIN faculty_years fy ON fy.id = m.faculty_year_id WHERE fy.faculty_id = ${facultyId})
    WHERE sf.faculty_id = ${facultyId}
    GROUP BY u.id, u.name, u.email, sf.created_at
    ORDER BY sf.created_at`;
  return rows.map((r) => ({ ...r, assignedAt: r.assignedAt.toISOString() }));
}

/** "Ajouter": an existing sub admin, by email. Adding someone already in the team is refused. */
export async function assignStaff(actorId: string, facultyId: string, email: string): Promise<{ userId: string }> {
  return prisma.$transaction(async (tx) => {
    const faculty = await tx.faculty.findUnique({ where: { id: facultyId }, select: { id: true } });
    if (!faculty) throw new AdminError("Faculté introuvable.");
    const user = await tx.user.findFirst({ where: { email: { equals: email.trim(), mode: "insensitive" } }, select: { id: true, role: true } });
    if (!user || user.role !== "SUB_ADMIN") throw new AdminError("Cet utilisateur n'est pas sous-admin");
    const created = await tx.staffFaculty.createMany({ data: [{ userId: user.id, facultyId }], skipDuplicates: true });
    if (created.count === 0) throw new AdminError("Ce sous-admin fait déjà partie de l'équipe.");
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: facultyId, facultyId, after: { staffAdded: user.id } });
    return { userId: user.id };
  }, TX);
}

/** "Retirer": takes effect on their next request (E4); their questions stay theirs (`createdById`). */
export async function unassignStaff(actorId: string, facultyId: string, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const removed = await tx.staffFaculty.deleteMany({ where: { userId, facultyId } });
    if (removed.count === 0) throw new AdminError("Ce sous-admin ne fait plus partie de l'équipe. Recharge la page.");
    // Exams they were still typing here go back to "Non attribué" (done ones stay as history)
    await tx.examAssignment.deleteMany({ where: { userId, doneAt: null, exam: { module: { facultyYear: { facultyId } } } } });
    await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: facultyId, facultyId, before: { staffRemoved: userId } });
  }, TX);
}

// Interested people ("Me prévenir") --------------------------------------

const LATEST_INTERESTS = 20;

export async function getFacultyInterests(facultyId: string): Promise<FacultyInterests> {
  const [total, pending, latest] = await Promise.all([
    prisma.facultyInterest.count({ where: { facultyId } }),
    prisma.facultyInterest.count({ where: { facultyId, notifiedAt: null } }),
    prisma.facultyInterest.findMany({
      where: { facultyId },
      orderBy: { createdAt: "desc" },
      take: LATEST_INTERESTS,
      select: { id: true, email: true, createdAt: true, notifiedAt: true },
    }),
  ]);
  return {
    total,
    pending,
    latest: latest.map((r) => ({
      id: r.id,
      email: maskEmail(r.email),
      createdAt: r.createdAt.toISOString(),
      notifiedAt: r.notifiedAt?.toISOString() ?? null,
    })),
  };
}

/** Full emails for the CSV export (admins only, checked by the action). */
export async function exportFacultyInterests(facultyId: string): Promise<{ slug: string; csv: string }> {
  const faculty = await prisma.faculty.findUnique({ where: { id: facultyId }, select: { slug: true } });
  if (!faculty) throw new AdminError("Faculté introuvable.");
  const rows = await prisma.facultyInterest.findMany({
    where: { facultyId },
    orderBy: { createdAt: "asc" },
    select: { email: true, createdAt: true, notifiedAt: true },
  });
  return { slug: faculty.slug, csv: interestsCsv(rows) };
}

/** Whether "Prévenir" may run (A7): active faculty, at least one year proposed to students, people waiting. */
async function notifyState(facultyId: string) {
  const faculty = await prisma.faculty.findUnique({
    where: { id: facultyId },
    select: {
      name: true,
      slug: true,
      isActive: true,
      _count: { select: { years: { where: { isActive: true } }, interests: { where: { notifiedAt: null } } } },
    },
  });
  if (!faculty) throw new AdminError("Faculté introuvable.");
  const reason = notifyBlockReason({ isActive: faculty.isActive, openYears: faculty._count.years, pending: faculty._count.interests });
  return { faculty, reason };
}

export interface NotifyOptions {
  /** Stop starting new batches after this long; the client calls again for the rest. */
  budgetMs?: number;
  send?: (to: string, facultyName: string, facultySlug: string) => Promise<void>;
  /** Refuse when the admin's page showed another count (someone else sent meanwhile). */
  expectedPending?: number;
}

/**
 * "Prévenir les N personnes" (decision A7): only people with `notifiedAt = null`, in batches;
 * each person is marked right after their email went out. The first failure stops the
 * loop: people already marked are never emailed again, so a retry continues there.
 * One audit row per call with the number sent.
 */
export async function notifyFacultyInterests(actorId: string, facultyId: string, options: NotifyOptions = {}): Promise<NotifyResult> {
  const { budgetMs = 40_000, send = sendFacultyOpenEmail, expectedPending } = options;
  const { faculty, reason } = await notifyState(facultyId);
  if (reason) throw new AdminError(reason);
  if (expectedPending !== undefined && expectedPending !== faculty._count.interests) {
    throw new AdminError(`Le nombre de personnes à prévenir a changé (${faculty._count.interests}). Recharge la page.`);
  }

  const startedAt = Date.now();
  let sent = 0;
  let error: string | null = null;
  while (Date.now() - startedAt < budgetMs) {
    const batch = await prisma.facultyInterest.findMany({
      where: { facultyId, notifiedAt: null },
      orderBy: { createdAt: "asc" },
      take: NOTIFY_BATCH,
      select: { id: true, email: true },
    });
    if (batch.length === 0) break;
    const results = await Promise.allSettled(
      batch.map(async (person) => {
        await send(person.email, faculty.name, faculty.slug);
        // Marked at once: a later failure in the batch never makes this person receive it twice
        await prisma.facultyInterest.updateMany({ where: { id: person.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
      }),
    );
    sent += results.filter((r) => r.status === "fulfilled").length;
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) {
      console.error("[faculty] notify stopped", failed.reason);
      error = "Un email n'a pas pu partir : l'envoi s'est arrêté. Relance pour continuer avec les personnes restantes.";
      break;
    }
  }

  if (sent > 0) {
    await prisma.$transaction((tx) =>
      writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty", entityId: facultyId, facultyId, after: { interestsNotified: sent } }),
    );
  }
  const remaining = await prisma.facultyInterest.count({ where: { facultyId, notifiedAt: null } });
  return { sent, remaining, error };
}

// ------------------------------------------------------------
// "Années" tab: the levels of one faculty
// ------------------------------------------------------------

/**
 * Every global level in order, with this faculty's year when it is opened, and the level's
 * current price in the other visible faculties where it is open (V4 price warning).
 */
export async function listFacultyYearsAdmin(facultyId: string, now: Date = new Date()): Promise<AdminFacultyYearRow[]> {
  const [levels, subscribers, others] = await Promise.all([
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
      WHERE fy.faculty_id = ${facultyId} AND s.starts_at <= ${now} AND s.expires_at > ${now} AND s.source <> 'TRIAL'
      GROUP BY s.faculty_year_id`,
    prisma.facultyYear.findMany({
      where: { facultyId: { not: facultyId }, isActive: true, faculty: { isActive: true } },
      orderBy: { faculty: { sortOrder: "asc" } },
      select: {
        studyYearId: true,
        priceDzd: true,
        promoPriceDzd: true,
        promoEndsAt: true,
        faculty: { select: { id: true, name: true } },
      },
    }),
  ]);
  const byYear = new Map(subscribers.map((s) => [s.facultyYearId, s.count]));
  const otherPrices: LevelPrice[] = others.map((y) => ({
    facultyId: y.faculty.id,
    facultyName: y.faculty.name,
    studyYearId: y.studyYearId,
    price: currentPrice(y, now).price,
  }));
  return levels.map(({ facultyYears, ...level }) => {
    const fy = facultyYears[0];
    return {
      otherPrices: otherPrices.filter((p) => p.studyYearId === level.id),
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
      await writeAudit(tx, { actorId, action: "CREATE", entityType: "faculty_year", entityId: created.id, facultyId, after: data });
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
      await writeAudit(tx, { actorId, action: "UPDATE", entityType: "faculty_year", entityId: id, facultyId, before, after: values });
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
      facultyId,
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
      await writeAudit(tx, { actorId, action: "DELETE", entityType: "faculty_year", entityId: id, facultyId, before: { facultyId, ...before } });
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
    await applyMoves(tx, list, id, direction, "study_year", actorId, null, (rowId, sortOrder) =>
      tx.studyYear.update({ where: { id: rowId }, data: { sortOrder }, select: { id: true } }),
    );
  }, TX);
}
