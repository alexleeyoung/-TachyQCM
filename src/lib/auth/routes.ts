// Route rules shared by the proxy and the auth pages.

import type { Role } from "@/lib/auth/roles";
import { CONTINUE_PATH, PICKER_PATH, facultyPath, parseStudentPath } from "@/lib/faculty/paths";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { can } from "@/lib/permissions";

export const LOGIN_PATH = "/login";
export const ADMIN_HOME = "/admin";
export const EDITOR_HOME = "/redaction";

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

/** Student pages under a faculty: `/<slug>/(dashboard|sessions|subscription|favorites|statistics)…`. */
export function isStudentRoute(pathname: string): boolean {
  return parseStudentPath(pathname) !== null;
}

/** Global account pages (`/settings/…`, outside any faculty). */
export const SETTINGS_ROOT = "/settings";

export function isAccountRoute(pathname: string): boolean {
  return matches(pathname, SETTINGS_ROOT);
}

/** Routes that need a session (student, account and staff areas). The picker and landing pages are public. */
export function isProtectedRoute(pathname: string): boolean {
  return isAdminRoute(pathname) || isEditorRoute(pathname) || isStudentRoute(pathname) || isAccountRoute(pathname);
}

/** A student's home: the last faculty's dashboard (decision R2), else the server resolves it (`/continue`). */
export function studentHome(lastFacultySlug?: string | null): string {
  return lastFacultySlug && isValidFacultySlug(lastFacultySlug) ? facultyPath(lastFacultySlug, "/dashboard") : CONTINUE_PATH;
}

/** After creating an account: the faculty's subscription page when they came from a landing page, else the picker. */
export function afterRegisterPath(facultySlug?: string | null): string {
  return facultySlug && isValidFacultySlug(facultySlug) ? facultyPath(facultySlug, "/subscription") : PICKER_PATH;
}

/** Where someone goes when they open a page their role can't: a sub admin to their workspace, others to their dashboard. */
export function homeFor(role: Role | null | undefined, lastFacultySlug?: string | null): string {
  if (can(role, "admin.access")) return ADMIN_HOME;
  if (can(role, "editor.access")) return EDITOR_HOME;
  return studentHome(lastFacultySlug);
}

/** Redirect for a signed-in user opening a staff area their role can't enter, or null when allowed. */
export function staffAreaRedirect(
  pathname: string,
  role: Role | null | undefined,
  lastFacultySlug?: string | null,
): string | null {
  if (isAdminRoute(pathname) && !can(role, "admin.access")) return homeFor(role, lastFacultySlug);
  if (isEditorRoute(pathname) && !can(role, "editor.access")) return studentHome(lastFacultySlug);
  return null;
}

/** Only same-origin paths are accepted as a redirect target (no open redirect). */
export function safeCallbackUrl(value: unknown, fallback: string = CONTINUE_PATH): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  // Don't send people back to the auth pages after signing in
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(value)) return fallback;
  return value;
}
