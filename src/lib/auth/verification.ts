// Email verification gate (pure rules, shared by the proxy, the Auth.js callbacks and the server).
// An email + password student must click the link sent at registration before using the student
// app. The token carries `verified` (read once at sign-in), so page loads never query the database.

import type { Role } from "@/lib/auth/roles";
import { isAccountRoute, isStudentRoute, safeCallbackUrl } from "@/lib/auth/routes";

/** "Vérifie ta boîte mail" screen. */
export const VERIFY_WAIT_PATH = "/verify-email/pending";

/** Client check of the waiting screen (and on focus): moves on as soon as the link was clicked elsewhere. */
export const VERIFY_POLL_MS = 10 * 1000;

/** Only students are blocked; staff never are (their tokens may say false: it doesn't matter). */
export function needsEmailVerification(role: Role | null | undefined, verified: boolean | null | undefined): boolean {
  return role === "USER" && verified !== true;
}

/** The waiting screen, keeping where the student was headed; `failed`: the first email couldn't be sent. */
export function verifyWaitPath(callbackUrl?: string | null, options: { failed?: boolean } = {}): string {
  const query = new URLSearchParams();
  const target = callbackUrl ? safeCallbackUrl(callbackUrl, "") : "";
  if (target) query.set("callbackUrl", target);
  if (options.failed) query.set("failed", "1");
  const search = query.toString();
  return search ? `${VERIFY_WAIT_PATH}?${search}` : VERIFY_WAIT_PATH;
}

/**
 * Proxy rule for an unverified student (no database): student and account pages go to the
 * waiting screen; public pages (picker, landing), auth pages and the API stay open. Null when allowed.
 */
export function verificationRedirect(pathname: string, search: string): string | null {
  if (!isStudentRoute(pathname) && !isAccountRoute(pathname)) return null;
  return verifyWaitPath(`${pathname}${search}`);
}

/**
 * The update sent after the link was clicked (`unstable_update({ user: { verified: true } })`).
 * Only a request: the jwt callback re-reads the database before trusting it.
 */
export function isVerificationRefresh(data: unknown): boolean {
  if (typeof data !== "object" || data === null || !("user" in data)) return false;
  const user = (data as { user: unknown }).user;
  return typeof user === "object" && user !== null && (user as { verified?: unknown }).verified === true;
}
