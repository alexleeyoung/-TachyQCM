"use server";

import { dismissActivationsSchema } from "@/lib/validations/activation";
import { requireActiveUser } from "@/server/auth";
import { unreadCount } from "@/server/notifications";
import { getPendingActivations, markActivationsSeen } from "@/server/subscription-notifications";
import type { PendingActivations } from "@/types/activation";

// Payment success: the success popup's data and its "seen" mark.

export type ActivationResult<T> = { success: true; data: T } | { success: false; error: string };

const ERROR = "Une erreur est survenue. Réessaie.";

export async function pendingActivationsAction(): Promise<ActivationResult<PendingActivations>> {
  const user = await requireActiveUser();
  try {
    return { success: true, data: await getPendingActivations(user.id) };
  } catch (error) {
    console.error("[activations:pending] failed", error);
    return { success: false, error: ERROR };
  }
}

/** The popup was closed (any way): seen once, on this device; returns the unread count for the bell. */
export async function dismissActivationsAction(input: unknown): Promise<ActivationResult<{ unread: number }>> {
  const parsed = dismissActivationsSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Données invalides." };
  const user = await requireActiveUser();
  try {
    await markActivationsSeen(user.id, parsed.data.ids);
    return { success: true, data: { unread: await unreadCount(user.id) } };
  } catch (error) {
    console.error("[activations:dismiss] failed", error);
    return { success: false, error: ERROR };
  }
}
