import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isRenewal, POPUP_MAX } from "@/lib/notifications/subscription";
import type { ActivationKind, ActivationSource, ActivationView, PendingActivations } from "@/types/activation";

// Payment success: one notification per new paid period (code, approved receipt, online payment,
// admin grant, transfer), written in the same transaction as the period, and the success popup
// shown once from it (`popup_seen_at`, stored in the database so it never shows on two devices).

type Tx = Prisma.TransactionClient;

export interface ActivationInput {
  subscriptionId: string;
  kind: ActivationKind;
  /** The admin who approved, granted or transferred (shown as the team); null for the student's own action. */
  actorId?: string | null;
  /** Small snapshot for the texts (transfer origin). */
  data?: Record<string, string> | null;
  /** The student did it themself (code): created read, popup already seen (P4). */
  seen?: boolean;
  now?: Date;
}

/**
 * Creates the notification of a new period in the caller's transaction. Students only; one per
 * period and kind (unique index), so a retried approval or a webhook delivered twice adds nothing.
 * Returns the notification id, or null when nothing was created.
 */
export async function notifyActivation(tx: Tx, input: ActivationInput): Promise<string | null> {
  const now = input.now ?? new Date();
  const actorId = input.actorId ?? null;
  const seenAt = input.seen ? now : null;
  const data = input.data ? JSON.stringify(input.data) : null;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO notifications (id, user_id, actor_id, actor_ids, actor_count, kind, subscription_id, faculty_id, data,
                               read_at, popup_seen_at, created_at, updated_at)
    SELECT ${randomUUID()}, s.user_id, ${actorId}::text,
           CASE WHEN ${actorId}::text IS NULL THEN ARRAY[]::text[] ELSE ARRAY[${actorId}::text] END, 1,
           ${input.kind}::"NotificationKind", s.id, fy.faculty_id, ${data}::jsonb, ${seenAt}, ${seenAt}, ${now}, ${now}
    FROM subscriptions s
    JOIN faculty_years fy ON fy.id = s.faculty_year_id
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ${input.subscriptionId} AND u.role = 'USER'
    ON CONFLICT (subscription_id, kind) WHERE subscription_id IS NOT NULL DO NOTHING
    RETURNING id`;
  return rows[0]?.id ?? null;
}

/** A rejected receipt (P6): a notification with the reason, no popup. */
export async function notifyReceiptRejected(tx: Tx, proofId: string, actorId: string, reason: string, now = new Date()): Promise<void> {
  const data = JSON.stringify({ reason });
  await tx.$executeRaw`
    INSERT INTO notifications (id, user_id, actor_id, actor_ids, actor_count, kind, payment_proof_id, faculty_id, data, created_at, updated_at)
    SELECT ${randomUUID()}, p.user_id, ${actorId}, ARRAY[${actorId}::text], 1, 'RECEIPT_REJECTED'::"NotificationKind",
           p.id, fy.faculty_id, ${data}::jsonb, ${now}, ${now}
    FROM payment_proofs p
    JOIN faculty_years fy ON fy.id = p.faculty_year_id
    JOIN users u ON u.id = p.user_id
    WHERE p.id = ${proofId} AND u.role = 'USER'
    ON CONFLICT (payment_proof_id, kind) WHERE payment_proof_id IS NOT NULL DO NOTHING`;
}

/** Popups still to show: periods not over yet (an ended gift shows nothing). One indexed count. */
export function pendingActivationCount(userId: string, now = new Date()): Promise<number> {
  return prisma.notification.count({
    where: { userId, popupSeenAt: null, subscriptionId: { not: null }, subscription: { expiresAt: { gt: now } } },
  });
}

interface ActivationRow {
  id: string;
  kind: ActivationKind;
  data: { fromFaculty?: string } | null;
  source: ActivationSource;
  starts_at: Date;
  expires_at: Date;
  created_at: Date;
  level_name: string;
  level_slug: string;
  unlocks_all_years: boolean;
  faculty_name: string;
  faculty_slug: string;
  faculty_color: string;
  code: string | null;
  visit_faculties: number;
  total: number;
}

function toView(r: ActivationRow): ActivationView {
  return {
    id: r.id,
    kind: r.kind,
    source: r.source,
    levelName: r.level_name,
    levelSlug: r.level_slug,
    facultyName: r.faculty_name,
    facultySlug: r.faculty_slug,
    facultyColor: r.faculty_color,
    unlocksAllYears: r.unlocks_all_years,
    startsAt: r.starts_at.toISOString(),
    expiresAt: r.expires_at.toISOString(),
    renewal: isRenewal(r.starts_at, r.created_at),
    visitFaculties: r.visit_faculties,
    code: r.code,
    fromFaculty: r.data?.fromFaculty ?? null,
  };
}

/** The user's activations matching `filter`, newest first. */
function loadActivations(userId: string, filter: Prisma.Sql, limit: number): Promise<ActivationRow[]> {
  return prisma.$queryRaw<ActivationRow[]>`
    SELECT n.id, n.kind::text AS kind, n.data, s.source::text AS source, s.starts_at, s.expires_at, s.created_at,
           sy.name AS level_name, sy.slug AS level_slug, sy.unlocks_all_years,
           f.name AS faculty_name, f.slug AS faculty_slug, f.color AS faculty_color, ac.code,
           (SELECT COUNT(*)::int FROM faculty_years fy2 JOIN faculties f2 ON f2.id = fy2.faculty_id
             WHERE fy2.study_year_id = fy.study_year_id AND fy2.faculty_id <> fy.faculty_id
               AND fy2.is_active AND f2.is_active) AS visit_faculties,
           COUNT(*) OVER ()::int AS total
    FROM notifications n
    JOIN subscriptions s ON s.id = n.subscription_id
    JOIN faculty_years fy ON fy.id = s.faculty_year_id
    JOIN faculties f ON f.id = fy.faculty_id
    JOIN study_years sy ON sy.id = fy.study_year_id
    LEFT JOIN approval_codes ac ON ac.id = s.approval_code_id
    WHERE n.user_id = ${userId} AND ${filter}
    ORDER BY n.created_at DESC, n.id DESC
    LIMIT ${limit}`;
}

/** The success popup: up to POPUP_MAX activations not seen yet, and how many there are (P3). */
export async function getPendingActivations(userId: string, now = new Date()): Promise<PendingActivations> {
  const rows = await loadActivations(userId, Prisma.sql`n.popup_seen_at IS NULL AND s.expires_at > ${now}`, POPUP_MAX);
  return { items: rows.map(toView), total: rows[0]?.total ?? 0 };
}

/** One activation of the user (the code card opens the popup with it at once, P4). */
export async function getActivation(userId: string, notificationId: string): Promise<ActivationView | null> {
  const rows = await loadActivations(userId, Prisma.sql`n.id = ${notificationId}`, 1);
  return rows[0] ? toView(rows[0]) : null;
}

/**
 * The popup was shown (closed in any way): own rows only, first device wins (compare-and-set on
 * `popup_seen_at IS NULL`, a second device updates nothing). Also marks them read.
 */
export async function markActivationsSeen(userId: string, ids: string[], now = new Date()): Promise<number> {
  const updated = await prisma.notification.updateMany({
    where: { userId, id: { in: ids }, popupSeenAt: null, subscriptionId: { not: null } },
    data: { popupSeenAt: now },
  });
  await prisma.notification.updateMany({ where: { userId, id: { in: ids }, readAt: null }, data: { readAt: now } });
  return updated.count;
}
