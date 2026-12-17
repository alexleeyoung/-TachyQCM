import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { DELETED_USER_NAME, IDENTITY_SELECT, publicIdentity } from "@/lib/profile/identity";
import {
  DEDUPE_MS,
  DEDUPED_KINDS,
  discussionPath,
  isKindOn,
  isTeamKind,
  NOTIFICATION_KINDS,
  NOTIFICATIONS_SHOWN,
  notificationText,
  type NotificationKind,
} from "@/lib/notifications/rules";
import {
  accountNotificationHref,
  accountNotificationText,
  isAccountKind,
  isRenewal,
  type AccountKind,
} from "@/lib/notifications/subscription";
import { truncate } from "@/lib/sessions/naming";
import type { ActivationSource } from "@/types/activation";
import type { NotificationList, NotificationView } from "@/types/notifications";

// In-app notifications (comments part 4). Written by the comment services inside their own
// transactions; read by the bell. While a notification is unread, a new action of the same kind
// on the same comment updates it (partial unique index `notifications_one_unread`), so 100 votes
// make one line "… et 99 autres".

/** One action (a vote, a reply, a pin, a removal) and the people to tell. */
export interface NotifyAction {
  actorId: string;
  /** The recipient's comment (or the thread's top-level comment for THREAD_REPLY). */
  commentId: string;
  /** The reply that caused it (reply kinds). */
  replyId?: string | null;
  questionId: string;
  facultyId: string;
}

export interface Recipient {
  userId: string;
  kind: NotificationKind;
}

/**
 * Creates or merges the notifications of one action, in the caller's transaction. Never the
 * actor themselves, never a kind the recipient turned off; a vote (or pin) by the same person on
 * the same comment notifies once in 24 h, even after being undone and redone.
 */
export async function notify(tx: Prisma.TransactionClient, action: NotifyAction, recipients: Recipient[], now = new Date()): Promise<number> {
  const wanted = recipients.filter((r) => r.userId !== action.actorId);
  if (wanted.length === 0) return 0;
  const prefs = await tx.user.findMany({ where: { id: { in: [...new Set(wanted.map((r) => r.userId))] } }, select: { id: true, notificationsOff: true } });
  const off = new Map(prefs.map((p) => [p.id, p.notificationsOff as string[]]));
  const kept = wanted.filter((r) => off.has(r.userId) && isKindOn(off.get(r.userId)!, r.kind));
  if (kept.length === 0) return 0;
  const payload = JSON.stringify(kept.map((r) => ({ id: randomUUID(), user_id: r.userId, kind: r.kind })));
  const since = new Date(now.getTime() - DEDUPE_MS);
  const deduped = [...DEDUPED_KINDS];
  return tx.$executeRaw`
    INSERT INTO notifications (id, user_id, actor_id, actor_ids, actor_count, kind, comment_id, reply_id, question_id, faculty_id, created_at, updated_at)
    SELECT e.id, e.user_id, ${action.actorId}, ARRAY[${action.actorId}]::text[], 1, e.kind::"NotificationKind",
           ${action.commentId}, ${action.replyId ?? null}, ${action.questionId}, ${action.facultyId}, ${now}, ${now}
    FROM jsonb_to_recordset(${payload}::jsonb) AS e(id text, user_id text, kind text)
    WHERE NOT (
      e.kind = ANY(${deduped}::text[])
      AND EXISTS (
        SELECT 1 FROM notifications n
        WHERE n.user_id = e.user_id AND n.kind = e.kind::"NotificationKind" AND n.comment_id = ${action.commentId}
          AND ${action.actorId} = ANY(n.actor_ids) AND n.updated_at > ${since}
      )
    )
    ON CONFLICT (user_id, kind, comment_id) WHERE read_at IS NULL
    DO UPDATE SET
      actor_id = EXCLUDED.actor_id,
      reply_id = COALESCE(EXCLUDED.reply_id, notifications.reply_id),
      updated_at = EXCLUDED.updated_at,
      actor_ids = CASE WHEN EXCLUDED.actor_id = ANY(notifications.actor_ids) THEN notifications.actor_ids
                       ELSE array_append(notifications.actor_ids, EXCLUDED.actor_id) END,
      actor_count = CASE WHEN EXCLUDED.actor_id = ANY(notifications.actor_ids) THEN notifications.actor_count
                         ELSE notifications.actor_count + 1 END`;
}

/** Unread notifications of a user (one indexed count). */
export function unreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

const YEAR_SELECT = { studyYear: { select: { name: true, slug: true } }, faculty: { select: { name: true, slug: true } } } as const;

const LIST_SELECT = {
  id: true,
  kind: true,
  actorCount: true,
  readAt: true,
  updatedAt: true,
  questionId: true,
  commentId: true,
  actor: { select: IDENTITY_SELECT },
  comment: { select: { parentId: true, hiddenReason: true } },
  reply: { select: { body: true, deletedAt: true, hiddenAt: true } },
  faculty: { select: { slug: true, name: true } },
  // Account kinds (payment success)
  data: true,
  subscription: { select: { source: true, startsAt: true, expiresAt: true, createdAt: true, facultyYear: { select: YEAR_SELECT } } },
  paymentProof: { select: { facultyYear: { select: YEAR_SELECT } } },
} satisfies Prisma.NotificationSelect;

type ListRow = Prisma.NotificationGetPayload<{ select: typeof LIST_SELECT }>;

/** A payment notification: no actor picture, an icon by kind, links to the dashboard or the receipts. */
function accountView(row: ListRow, kind: AccountKind): NotificationView | null {
  const sub = row.subscription;
  const year = sub?.facultyYear ?? row.paymentProof?.facultyYear;
  if (!year) return null;
  const data = (row.data ?? {}) as { fromFaculty?: string; reason?: string };
  return {
    id: row.id,
    kind,
    text: accountNotificationText({
      kind,
      source: (sub?.source ?? null) as ActivationSource | null,
      levelName: year.studyYear.name,
      facultyName: year.faculty.name,
      expiresAt: sub?.expiresAt.toISOString() ?? null,
      renewal: sub ? isRenewal(sub.startsAt, sub.createdAt) : false,
      fromFaculty: data.fromFaculty ?? null,
      reason: data.reason ?? null,
    }),
    excerpt: null,
    actor: null,
    href: accountNotificationHref(kind, year.faculty.slug, year.studyYear.slug),
    facultyName: row.faculty.name,
    read: row.readAt !== null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toView(row: ListRow): NotificationView | null {
  if (isAccountKind(row.kind)) return accountView(row, row.kind);
  if (!row.comment || !row.questionId || !row.commentId) return null;
  const kind = row.kind as NotificationKind;
  const team = isTeamKind(kind);
  // Part 6: the actor as everyone sees them; an account deleted since then is "Utilisateur supprimé"
  const identity = row.actor ? publicIdentity(row.actor) : { name: DELETED_USER_NAME, initials: "", avatarUrl: null, avatarClass: "bg-muted text-muted-foreground" };
  const actorName = identity.name;
  const replyPublic = row.reply && !row.reply.deletedAt && !row.reply.hiddenAt;
  return {
    id: row.id,
    kind,
    text: notificationText({ kind, actorName, actorCount: row.actorCount, onReply: row.comment.parentId !== null, reason: row.comment.hiddenReason }),
    excerpt: replyPublic ? truncate(row.reply!.body.replace(/\s+/g, " ").trim(), 120) : null,
    actor:
      team ? null : { initials: identity.initials, image: identity.avatarUrl, avatarClass: identity.avatarClass },
    href: discussionPath(row.faculty.slug, row.questionId, row.commentId),
    facultyName: row.faculty.name,
    read: row.readAt !== null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The bell: last notifications, latest action first, and the unread count. */
export async function listNotifications(userId: string): Promise<NotificationList> {
  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: NOTIFICATIONS_SHOWN,
      select: LIST_SELECT,
    }),
    unreadCount(userId),
  ]);
  return { items: rows.map(toView).filter((v): v is NotificationView => v !== null), unread };
}

/** Marks some (or every) unread notification of the user as read; returns the unread left. */
export async function markRead(userId: string, ids: string[] | "all", now = new Date()): Promise<number> {
  await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(ids === "all" ? {} : { id: { in: ids } }) },
    data: { readAt: now },
  });
  return unreadCount(userId);
}

/** Settings: the kinds turned on; null when the account was deleted (the page signs the token out). */
export async function getNotificationSettings(userId: string): Promise<Record<NotificationKind, boolean> | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationsOff: true } });
  if (!user) return null;
  const off = user.notificationsOff as string[];
  return Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, isKindOn(off, k)])) as Record<NotificationKind, boolean>;
}

export async function setNotificationKind(userId: string, kind: NotificationKind, on: boolean): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { notificationsOff: true } });
  const off = new Set(user.notificationsOff as string[]);
  if (on) off.delete(kind);
  else off.add(kind);
  await prisma.user.update({ where: { id: userId }, data: { notificationsOff: { set: [...off] as NotificationKind[] } } });
}
