"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { signOut } from "@/lib/auth";
import { SELF_DELETED_LOGIN_PATH, STAFF_DELETE_MESSAGE } from "@/lib/auth/delete-account";
import { deleteOwnAccount } from "@/server/account-deletion";
import { requireActiveUser } from "@/server/auth";
import { clientIp, rateLimit } from "@/server/rate-limit";

export interface DeleteAccountState {
  error?: string;
  /** Error shown under the field (wrong password / word). */
  fieldError?: string;
}

const deleteAccountSchema = z.object({ confirmation: z.string().min(1).max(200) });

/** "Supprimer définitivement" (/settings/account): signs out and lands on the login page. */
export async function deleteAccountAction(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  // A replaced device is signed out here instead of deleting the account
  const user = await requireActiveUser();
  if (user.role !== "USER") return { error: STAFF_DELETE_MESSAGE };
  const parsed = deleteAccountSchema.safeParse({ confirmation: formData.get("confirmation") });
  if (!parsed.success) return { fieldError: "Ce champ est requis." };
  if (!(await rateLimit("delete-account", `${clientIp(await headers())}:${user.id}`))) {
    return { error: "Trop de tentatives. Réessaie dans 15 minutes." };
  }

  let outcome;
  try {
    outcome = await deleteOwnAccount(user.id, parsed.data.confirmation);
  } catch (error) {
    console.error("[delete-account] failed", error);
    return { error: "La suppression a échoué. Réessaie." };
  }
  if (outcome === "wrong-password") return { fieldError: "Mot de passe incorrect." };
  if (outcome === "wrong-word") return { fieldError: "Tape SUPPRIMER pour confirmer." };
  if (outcome === "staff") return { error: STAFF_DELETE_MESSAGE };
  // "ok" or already gone: clear the cookie (no session to release, the row is gone)
  await signOut({ redirectTo: SELF_DELETED_LOGIN_PATH });
  return {};
}
