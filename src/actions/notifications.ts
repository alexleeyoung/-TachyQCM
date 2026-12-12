"use server";

import { z } from "zod";

import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notifications/rules";
import { requireActiveUser, requireUser } from "@/server/auth";
import { listNotifications, markRead, setNotificationKind } from "@/server/notifications";
import type { NotificationList } from "@/types/notifications";

// The bell and the notification settings (comments part 4).

export type NotificationResult<T> = { success: true; data: T } | { success: false; error: string };

const ERROR = "Une erreur est survenue. Réessaie.";

export async function listNotificationsAction(): Promise<NotificationResult<NotificationList>> {
  const user = await requireUser();
  try {
    return { success: true, data: await listNotifications(user.id) };
  } catch (error) {
    console.error("[notifications:list] failed", error);
    return { success: false, error: ERROR };
  }
}

const markSchema = z.union([z.literal("all"), z.array(z.string().trim().min(1).max(40)).min(1).max(50)]);

/** Read one (opened) or all ("Tout marquer comme lu"); returns the unread left. */
export async function markNotificationsReadAction(input: unknown): Promise<NotificationResult<{ unread: number }>> {
  const user = await requireUser();
  const parsed = markSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Données invalides." };
  try {
    return { success: true, data: { unread: await markRead(user.id, parsed.data) } };
  } catch (error) {
    console.error("[notifications:read] failed", error);
    return { success: false, error: ERROR };
  }
}

const kindSchema = z.object({ kind: z.enum(NOTIFICATION_KINDS), on: z.boolean() });

export async function setNotificationKindAction(input: unknown): Promise<NotificationResult<{ kind: NotificationKind; on: boolean }>> {
  const user = await requireActiveUser();
  const parsed = kindSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Données invalides." };
  try {
    await setNotificationKind(user.id, parsed.data.kind, parsed.data.on);
    return { success: true, data: parsed.data };
  } catch (error) {
    console.error("[notifications:settings] failed", error);
    return { success: false, error: ERROR };
  }
}
