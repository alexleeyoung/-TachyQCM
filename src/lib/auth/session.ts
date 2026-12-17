// One device at a time (Business Rules → Single active session). Pure rules, shared by the
// proxy, the Auth.js callbacks and the server; the database work is in src/server/active-session.ts.

import type { Role } from "@/lib/auth/roles";

export type SessionStatus = "active" | "pending";

export const CONFIRM_PATH = "/login/confirm";
export const SESSION_STATUS_PATH = "/api/session/status";
export const REPLACED_LOGIN_PATH = "/login?reason=replaced";
/**
 * Route handler signing out a token whose account no longer exists (deleted by an admin):
 * pages can't clear cookies, so they redirect here. It refuses to sign out an existing account.
 */
export const ACCOUNT_GONE_PATH = "/account-gone";
export const DELETED_LOGIN_PATH = "/login?reason=deleted";

/** A pending login (account in use elsewhere) must be confirmed within 10 minutes. */
export const PENDING_TTL_MS = 10 * 60 * 1000;
/** Client check of a visible student tab. */
export const SESSION_POLL_MS = 60 * 1000;

/** GET /api/session/status */
export interface SessionStatusResponse {
  /** false: the account was taken by a login on another device, or deleted (`gone`). */
  ok: boolean;
  /** true: the account no longer exists. */
  gone?: boolean;
  /** false: nothing to watch (signed out or staff, decision S2), the client stops checking. */
  watch: boolean;
  /** Unread notifications (comments part 4), for the bell. */
  unread?: number;
  /** Success popups still to show (payment success). */
  activations?: number;
}

/** Window event carrying the unread count from the status tick to the bell. */
export const UNREAD_EVENT = "tq:unread";
/** Window event carrying the pending success popups from the status tick to the popup host. */
export const ACTIVATION_EVENT = "tq:activation";

export const REPLACED_TITLE = "Tu as été déconnecté";
export const REPLACED_MESSAGE =
  "Ton compte vient d'être connecté sur un autre appareil. Un compte ne peut être utilisé que sur un seul appareil à la fois.";

export const DELETED_TITLE = "Ce compte n'existe plus";
export const DELETED_MESSAGE =
  "Ce compte a été supprimé. Connecte-toi avec un autre compte ou crée-en un nouveau.";

/** Only students are limited to one device (decision S2): staff never claim, wait or get logged out. */
export function claimsSession(role: Role | null | undefined): boolean {
  return role === "USER";
}

/** Token status after the sign-in claim: staff are always active; a student is active only if the claim succeeded. */
export function statusAfterClaim(role: Role, claimed: boolean): SessionStatus {
  return !claimsSession(role) || claimed ? "active" : "pending";
}

export function isPendingExpired(pendingSince: number | null | undefined, now: number): boolean {
  return !pendingSince || now - pendingSince > PENDING_TTL_MS;
}

/**
 * Token check without the database (every request). Tokens from before single sessions have
 * no sid, and tokens from before the email verification gate have no `verified`: they end, so
 * everyone logs in once after each deploy. A pending login ends after 10 minutes.
 */
export function isTokenUsable(
  token: { id?: string; sid?: string; status?: SessionStatus; pendingSince?: number; verified?: boolean },
  now: number,
): boolean {
  if (!token.id || !token.sid || typeof token.verified !== "boolean") return false;
  return token.status !== "pending" || !isPendingExpired(token.pendingSince, now);
}

/**
 * The update sent by "Continuer ici" (`unstable_update({ user: { status: "active" } })`). Only a
 * request: the jwt callback acts on it for a pending token, and writes the claim itself.
 */
export function isTakeoverRequest(data: unknown): boolean {
  if (typeof data !== "object" || data === null || !("user" in data)) return false;
  const user = (data as { user: unknown }).user;
  return typeof user === "object" && user !== null && (user as { status?: unknown }).status === "active";
}

/** Whether a token's session is still the account's one: always for staff, else the sids must match. */
export function isSessionCurrent(role: Role, sessionId: string | null | undefined, activeSessionId: string | null): boolean {
  if (!claimsSession(role)) return true;
  return Boolean(sessionId) && sessionId === activeSessionId;
}

export type SessionState = "active" | "replaced" | "gone";

/** A token against its account row (`null` = the account was deleted). */
export function sessionStateOf(
  role: Role,
  sessionId: string | null | undefined,
  row: { activeSessionId: string | null } | null,
): SessionState {
  if (!row) return "gone";
  return isSessionCurrent(role, sessionId, row.activeSessionId) ? "active" : "replaced";
}

/** Where a signed-out session goes, with the message the login page shows. */
export function signedOutPath(state: Exclude<SessionState, "active">): string {
  return state === "gone" ? DELETED_LOGIN_PATH : REPLACED_LOGIN_PATH;
}

/**
 * Proxy rule for a pending token (no database): only the confirm page and the session
 * endpoints are open; every other page goes to /login/confirm, keeping where it was headed.
 * Null when the path is allowed.
 */
export function pendingRedirect(pathname: string, search: string): string | null {
  if (pathname === CONFIRM_PATH || pathname.startsWith("/api/")) return null;
  const target = new URLSearchParams();
  // The page the login was headed to; auth pages themselves aren't a destination
  if (!/^\/(login|register|forgot-password|reset-password)(\/|$)/.test(pathname)) {
    target.set("callbackUrl", `${pathname}${search}`);
  }
  const query = target.toString();
  return query ? `${CONFIRM_PATH}?${query}` : CONFIRM_PATH;
}

/** Short device description from the user agent, e.g. "Android – Chrome". */
export function describeSession(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";

  const os = /android/i.test(ua)
    ? "Android"
    : /iphone/i.test(ua)
      ? "iPhone"
      : /ipad/i.test(ua)
        ? "iPad"
        : /windows/i.test(ua)
          ? "Windows"
          : /mac os/i.test(ua)
            ? "Mac"
            : /linux/i.test(ua)
              ? "Linux"
              : "Appareil";

  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /opr\/|opera/i.test(ua)
      ? "Opera"
      : /samsungbrowser/i.test(ua)
        ? "Samsung Internet"
        : /firefox|fxios/i.test(ua)
          ? "Firefox"
          : /chrome|crios/i.test(ua)
            ? "Chrome"
            : /safari/i.test(ua)
              ? "Safari"
              : "Navigateur";

  return `${os} – ${browser}`;
}
