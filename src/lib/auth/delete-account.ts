// "Supprimer mon compte" (/settings/account): paths and small rules shared by page, action and tests.

import type { Role } from "@/lib/auth/roles";

export const ACCOUNT_SETTINGS_PATH = "/settings/account";

/** Where a student lands once their own account is deleted (signed out). */
export const SELF_DELETED_LOGIN_PATH = "/login?reason=account-deleted";
export const SELF_DELETED_MESSAGE = "Ton compte a été supprimé. Tu peux en créer un nouveau quand tu veux.";

/** Google-only accounts (no password) type this word to confirm (decision D1). */
export const DELETE_WORD = "SUPPRIMER";

/** D2: staff accounts are deleted by an admin, never from the settings. */
export const STAFF_DELETE_MESSAGE = "Les comptes de l'équipe ne peuvent pas être supprimés ici. Demande à un administrateur.";

export function canDeleteOwnAccount(role: Role): boolean {
  return role === "USER";
}

/** Case and surrounding spaces don't matter: "supprimer " counts. */
export function deleteWordMatches(value: string): boolean {
  return value.trim().toUpperCase() === DELETE_WORD;
}

/** Whether "Supprimer définitivement" can be pressed: the password, or the word, is typed. */
export function canConfirmDeletion(hasPassword: boolean, value: string): boolean {
  return hasPassword ? value.length > 0 : deleteWordMatches(value);
}

/** "Tu perdras 120 jours d'accès à 3A · Alger" for a running period. */
export function daysLeft(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
}
