// Route rules shared by the proxy and the auth pages.

import type { Role } from "@/lib/auth/devices";
import { can } from "@/lib/permissions";

export const LOGIN_PATH = "/login";
export const DEFAULT_REDIRECT = "/dashboard";
export const AFTER_REGISTER_REDIRECT = "/subscription";
export const ADMIN_HOME = "/admin";
export const EDITOR_HOME = "/redaction";

const STUDENT_PREFIXES = ["/dashboard", "/sessions", "/favorites", "/statistics", "/subscription", "/settings"];

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isAdminRoute(pathname: string): boolean {
  return matches(pathname, ADMIN_HOME);
}

/** The sub admins' question workspace. */
export function isEditorRoute(pathname: string): boolean {
  return matches(pathname, EDITOR_HOME);
}

export function isStudentRoute(pathname: string): boolean {
  return STUDENT_PREFIXES.some((p) => matches(pathname, p));
}

/** Routes that need a session (student area and staff areas). Everything else is public. */
export function isProtectedRoute(pathname: string): boolean {
  return isAdminRoute(pathname) || isEditorRoute(pathname) || isStudentRoute(pathname);
}

/** Where someone goes when they open a page their role can't: a sub admin to their workspace, others to the dashboard. */
export function homeFor(role: Role | null | undefined): string {
  if (can(role, "admin.access")) return ADMIN_HOME;
  if (can(role, "editor.access")) return EDITOR_HOME;
  return DEFAULT_REDIRECT;
}

/** Redirect for a signed-in user opening a staff area their role can't enter, or null when allowed. */
export function staffAreaRedirect(pathname: string, role: Role | null | undefined): string | null {
  if (isAdminRoute(pathname) && !can(role, "admin.access")) return homeFor(role);
  if (isEditorRoute(pathname) && !can(role, "editor.access")) return DEFAULT_REDIRECT;
  return null;
}

/** Only same-origin paths are accepted as a redirect target (no open redirect). */
export function safeCallbackUrl(value: unknown, fallback: string = DEFAULT_REDIRECT): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  // Don't send people back to the auth pages after signing in
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(value)) return fallback;
  return value;
}
