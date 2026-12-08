import "server-only";

import { randomInt } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import {
  NO_LABEL_SEGMENT,
  batchStatus,
  codeStatus,
  generateCode,
  labelKey,
  parseCodeQuery,
  type BatchRow,
  type CodeStatus,
} from "@/lib/admin/codes";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { formatCode } from "@/lib/subscriptions/codes";
import type { SessionUser } from "@/server/auth";
import { writeAudit } from "@/server/audit";
import { NOT_IN_FACULTY, assertFacultyYearIn } from "@/server/admin/scope";
import type { BatchCode, BatchDetail, CodeSearchResult, CodeYearOption, CodesOverview, GeneratedBatch } from "@/types/admin-codes";

// Approval codes (admin part 9), inside one faculty. A batch is its label within the
// faculty (unique there); codes made before this part without a label form one batch.

const TX = { timeout: 30_000, maxWait: 10_000 };
/** Collisions are near impossible (31⁸ codes); a few rounds is plenty. */
const MAX_ROUNDS = 5;
const ENTITY = "approval_code_batch";

/** The audit row's entity id of a batch (its label; "-" for the unlabelled codes). */
function batchEntityId(label: string | null): string {
  return label ?? NO_LABEL_SEGMENT;
}

function batchWhere(facultyId: string, label: string | null): Prisma.ApprovalCodeWhereInput {
  return { batchLabel: label, facultyYear: { facultyId } };
}

/** "3A · Oran" */
function yearLabel(studyYear: { slug: string; name: string }, facultyName: string): string {
  return `${levelShort(studyYear)} · ${facultyName}`;
}

async function loadYears(facultyId: string): Promise<CodeYearOption[]> {
  const years = await prisma.facultyYear.findMany({
    where: { facultyId },
    orderBy: { studyYear: { sortOrder: "asc" } },
    select: { id: true, isActive: true, studyYear: { select: { slug: true, name: true, unlocksAllYears: true } } },
  });
  return years.map((y) => ({
    id: y.id,
    short: levelShort(y.studyYear),
    name: y.studyYear.name,
    isActive: y.isActive,
    unlocksAllYears: y.studyYear.unlocksAllYears,
  }));
}

interface BatchRaw {
  label: string | null;
  yearIds: string[];
  total: number;
  used: number;
  expired: number;
  validUntil: Date;
  createdAt: Date;
  creator: string | null;
}

/** Every batch of the faculty with its counts (one grouped query), its levels and every label. */
export async function listBatches(facultyId: string, now: Date = new Date()): Promise<CodesOverview> {
  const [rows, years] = await Promise.all([
    prisma.$queryRaw<BatchRaw[]>`
      SELECT ac.batch_label AS "label",
             array_agg(DISTINCT ac.faculty_year_id) AS "yearIds",
             COUNT(*)::int AS "total",
             COUNT(ac.used_at)::int AS "used",
             COUNT(*) FILTER (WHERE ac.used_at IS NULL AND ac.valid_until <= ${now})::int AS "expired",
             MAX(ac.valid_until) AS "validUntil",
             MIN(ac.created_at) AS "createdAt",
             (array_agg(COALESCE(u.name, u.email) ORDER BY ac.created_at) FILTER (WHERE u.id IS NOT NULL))[1] AS "creator"
      FROM approval_codes ac
      JOIN faculty_years fy ON fy.id = ac.faculty_year_id
      LEFT JOIN users u ON u.id = ac.created_by_id
      WHERE fy.faculty_id = ${facultyId}
      GROUP BY ac.batch_label
    `,
    loadYears(facultyId),
  ]);
  const shortOf = new Map(years.map((y) => [y.id, y.short]));
  const batches: BatchRow[] = rows.map((r) => ({
    label: r.label,
    facultyYearIds: r.yearIds,
    levels: r.yearIds.map((id) => shortOf.get(id) ?? "?").join(", "),
    total: r.total,
    used: r.used,
    expired: r.expired,
    validUntil: r.validUntil.toISOString(),
    createdAt: r.createdAt.toISOString(),
    creator: r.creator,
    status: batchStatus(r),
  }));
  return { batches, years, labels: rows.flatMap((r) => (r.label === null ? [] : [r.label])) };
}

/** The instants a batch was revoked at (its codes' `validUntil` was set to them). */
async function revokeInstants(facultyId: string, label: string | null): Promise<Set<number>> {
  const rows = await prisma.auditLog.findMany({
    where: { entityType: ENTITY, entityId: batchEntityId(label), facultyId, action: "UPDATE" },
    select: { after: true },
  });
  const instants = new Set<number>();
  for (const { after } of rows) {
    const at = after && typeof after === "object" && !Array.isArray(after) ? after.revokedAt : undefined;
    if (typeof at === "string") instants.add(new Date(at).getTime());
  }
  return instants;
}

/** A batch of this faculty and its codes; null when the faculty has no such batch. */
export async function getBatch(facultyId: string, label: string | null, now: Date = new Date()): Promise<BatchDetail | null> {
  const [codes, revoked] = await Promise.all([
    prisma.approvalCode.findMany({
      where: batchWhere(facultyId, label),
      orderBy: [{ createdAt: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        usedAt: true,
        validUntil: true,
        createdAt: true,
        createdBy: { select: { name: true, email: true } },
        usedBy: { select: { id: true, email: true, name: true } },
        facultyYear: { select: { studyYear: { select: { slug: true, name: true } }, faculty: { select: { name: true } } } },
      },
    }),
    revokeInstants(facultyId, label),
  ]);
  if (codes.length === 0) return null;

  const counts: Record<CodeStatus, number> = { available: 0, used: 0, expired: 0, revoked: 0 };
  const rows: BatchCode[] = codes.map((c) => {
    const status = codeStatus(c, now, revoked);
    counts[status] += 1;
    return {
      id: c.id,
      code: c.code,
      status,
      yearLabel: yearLabel(c.facultyYear.studyYear, c.facultyYear.faculty.name),
      yearName: c.facultyYear.studyYear.name,
      validUntil: c.validUntil.toISOString(),
      usedAt: c.usedAt?.toISOString() ?? null,
      usedBy: c.usedBy,
    };
  });
  const creator = codes.find((c) => c.createdBy)?.createdBy;
  return {
    label,
    codes: rows,
    yearLabels: [...new Set(rows.map((r) => r.yearLabel))],
    createdAt: codes[0].createdAt.toISOString(),
    creator: creator ? (creator.name ?? creator.email) : null,
    counts,
    validUntil: new Date(Math.max(...codes.map((c) => c.validUntil.getTime()))).toISOString(),
  };
}

export interface GenerateInput {
  facultyYearId: string;
  count: number;
  label: string;
  validUntil: Date;
}

/** Fresh random codes of a faculty, none repeated within the round. */
function freshCodes(facultyCode: string, count: number): string[] {
  const codes = new Set<string>();
  while (codes.size < count) codes.add(formatCode(facultyCode, generateCode(randomInt)));
  return [...codes];
}

/**
 * Generates a batch in one transaction: the label must be free in the faculty (compared
 * without case or accents, serialized by a lock per faculty), codes are inserted with
 * `skipDuplicates` and the missing ones retried; one audit row for the whole batch.
 */
export async function generateBatch(actor: SessionUser, facultyId: string, input: GenerateInput): Promise<GeneratedBatch> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`codes:${facultyId}`}))`;
    await assertFacultyYearIn(tx, facultyId, input.facultyYearId);
    const faculty = await tx.faculty.findUniqueOrThrow({ where: { id: facultyId }, select: { code: true } });

    const labels = await tx.approvalCode.findMany({
      where: { facultyYear: { facultyId }, batchLabel: { not: null } },
      distinct: ["batchLabel"],
      select: { batchLabel: true },
    });
    const key = labelKey(input.label);
    if (labels.some((l) => l.batchLabel !== null && labelKey(l.batchLabel) === key)) {
      throw new AdminError("Ce nom de lot existe déjà dans cette faculté.");
    }

    let inserted = 0;
    for (let round = 0; round < MAX_ROUNDS && inserted < input.count; round++) {
      const result = await tx.approvalCode.createMany({
        data: freshCodes(faculty.code, input.count - inserted).map((code) => ({
          code,
          batchLabel: input.label,
          facultyYearId: input.facultyYearId,
          createdById: actor.id,
          validUntil: input.validUntil,
        })),
        skipDuplicates: true,
      });
      inserted += result.count;
    }
    if (inserted < input.count) throw new Error(`generateBatch: only ${inserted} of ${input.count} codes inserted`);

    await writeAudit(tx, {
      actorId: actor.id,
      action: "CREATE",
      entityType: ENTITY,
      entityId: batchEntityId(input.label),
      facultyId,
      after: {
        label: input.label,
        facultyYearId: input.facultyYearId,
        count: input.count,
        validUntil: input.validUntil.toISOString(),
      },
    });
    return { label: input.label, count: input.count };
  }, TX);
}

async function assertBatchIn(tx: Prisma.TransactionClient, facultyId: string, label: string | null): Promise<void> {
  const found = await tx.approvalCode.findFirst({ where: batchWhere(facultyId, label), select: { id: true } });
  if (!found) throw new AdminError(NOT_IN_FACULTY);
}

/**
 * "Révoquer les codes non utilisés" (lost batch, seller gone): their deadline becomes now,
 * so redeem refuses them (no schema change). Codes already past their deadline stay as they are.
 */
export async function revokeUnused(actor: SessionUser, facultyId: string, label: string | null, now: Date = new Date()): Promise<{ count: number }> {
  return prisma.$transaction(async (tx) => {
    await assertBatchIn(tx, facultyId, label);
    const { count } = await tx.approvalCode.updateMany({
      where: { ...batchWhere(facultyId, label), usedAt: null, validUntil: { gt: now } },
      data: { validUntil: now },
    });
    if (count === 0) throw new AdminError("Aucun code disponible à révoquer dans ce lot.");
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: ENTITY,
      entityId: batchEntityId(label),
      facultyId,
      after: { revokedAt: now.toISOString(), count },
    });
    return { count };
  }, TX);
}

/** "Prolonger": every unused code of the batch (expired or revoked ones too) gets the new deadline. */
export async function extendBatch(actor: SessionUser, facultyId: string, label: string | null, validUntil: Date): Promise<{ count: number }> {
  return prisma.$transaction(async (tx) => {
    await assertBatchIn(tx, facultyId, label);
    const { count } = await tx.approvalCode.updateMany({
      where: { ...batchWhere(facultyId, label), usedAt: null },
      data: { validUntil },
    });
    if (count === 0) throw new AdminError("Tous les codes de ce lot sont déjà utilisés.");
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: ENTITY,
      entityId: batchEntityId(label),
      facultyId,
      after: { extendedTo: validUntil.toISOString(), count },
    });
    return { count };
  }, TX);
}

/** Every code of a batch, for the CSV and the print page (null when the faculty has no such batch). */
export async function getBatchExport(facultyId: string, label: string | null, now: Date = new Date()) {
  const batch = await getBatch(facultyId, label, now);
  return batch && { label: batch.label, codes: batch.codes };
}

/**
 * Support ("mon code ne marche pas"): any code, from any faculty. The new format names its
 * faculty, which the reply uses when the code doesn't exist.
 */
export async function findCode(raw: string, now: Date = new Date()): Promise<CodeSearchResult> {
  const query = parseCodeQuery(raw);
  if (!query.ok) return { found: false, reason: "format", facultyName: null };

  const row = await prisma.approvalCode.findUnique({
    where: { code: query.code },
    select: {
      code: true,
      batchLabel: true,
      usedAt: true,
      validUntil: true,
      createdAt: true,
      usedBy: { select: { id: true, email: true, name: true } },
      subscription: { select: { startsAt: true, expiresAt: true } },
      facultyYear: {
        select: { facultyId: true, studyYear: { select: { slug: true, name: true } }, faculty: { select: { slug: true, name: true } } },
      },
    },
  });
  if (!row) {
    const faculty = query.facultyCode ? await prisma.faculty.findUnique({ where: { code: query.facultyCode }, select: { name: true } }) : null;
    return { found: false, reason: "unknown", facultyName: faculty?.name ?? null };
  }

  const revoked = row.usedAt ? new Set<number>() : await revokeInstants(row.facultyYear.facultyId, row.batchLabel);
  return {
    found: true,
    lookup: {
      code: row.code,
      format: query.format,
      faculty: row.facultyYear.faculty,
      yearLabel: yearLabel(row.facultyYear.studyYear, row.facultyYear.faculty.name),
      batchLabel: row.batchLabel,
      status: codeStatus(row, now, revoked),
      validUntil: row.validUntil.toISOString(),
      createdAt: row.createdAt.toISOString(),
      usedAt: row.usedAt?.toISOString() ?? null,
      usedBy: row.usedBy,
      subscription: row.subscription && {
        startsAt: row.subscription.startsAt.toISOString(),
        expiresAt: row.subscription.expiresAt.toISOString(),
      },
    },
  };
}
