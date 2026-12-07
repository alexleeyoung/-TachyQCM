import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "@/generated/prisma/enums";

export interface AuditEntry {
  actorId: string;
  action: AuditAction;
  /** "study_year", "source", "payment_proof", … (snake_case, like the table names). */
  entityType: string;
  entityId: string;
  /** Faculty the action worked in (the admin URL's); the audit log filters on it. */
  facultyId?: string | null;
  before?: Prisma.InputJsonValue | null;
  after?: Prisma.InputJsonValue | null;
}

function toRow(entry: AuditEntry) {
  return {
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    facultyId: entry.facultyId ?? null,
    before: entry.before ?? undefined,
    after: entry.after ?? undefined,
  };
}

/** One audit row, written with the change it describes (same transaction). */
export async function writeAudit(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
  await tx.auditLog.create({ data: toRow(entry), select: { id: true } });
}

/** Several audit rows in one statement (e.g. a pasted list of courses). */
export async function writeAudits(tx: Prisma.TransactionClient, entries: readonly AuditEntry[]): Promise<void> {
  if (entries.length > 0) await tx.auditLog.createMany({ data: entries.map(toRow) });
}
