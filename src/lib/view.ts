// The three views of the app and the "return to where you were" rules of the view switcher.

import type { Role } from "@/lib/auth/devices";
import {
  ADMIN_HOME,
  EDITOR_HOME,
  isAdminRoute,
  isEditorRoute,
  isStudentRoute,
  safeCallbackUrl,
} from "@/lib/auth/routes";
import { CONTINUE_PATH } from "@/lib/faculty/paths";
import { can } from "@/lib/permissions";

export type View = "student" | "admin" | "editor";
/** A staff member's work area: the admin panel or the question workspace. */
export type WorkView = Exclude<View, "student">;

export const VIEW_HOME: Record<View, string> = {
  // Resolved on the server: the last faculty's dashboard, else the picker
  student: CONTINUE_PATH,
  admin: ADMIN_HOME,
  editor: EDITOR_HOME,
};

/** Last page of the student view / of the work area, written when switching away from it. */
export const LAST_PATH_COOKIE = { student: "tq_last_student", work: "tq_last_work" } as const;
const LAST_PATH_MAX_AGE = 60 * 60 * 24 * 30;

/** The work area the switcher offers this role, or null for students. */
export function workAreaFor(role: Role | null | undefined): WorkView | null {
  if (can(role, "admin.access")) return "admin";
  if (can(role, "editor.access")) return "editor";
  return null;
}

export function viewOfPath(path: string): View | null {
  const pathname = path.split(/[?#]/)[0];
  if (isAdminRoute(pathname)) return "admin";
  if (isEditorRoute(pathname)) return "editor";
  if (isStudentRoute(pathname)) return "student";
  return null;
}

/** The remembered path if it is a same-origin page of that view (faculty paths for students), else the view's home. */
export function lastPathFor(view: View, remembered: string | undefined): string {
  const path = safeCallbackUrl(remembered, VIEW_HOME[view]);
  return viewOfPath(path) === view ? path : VIEW_HOME[view];
}

/** document.cookie string remembering `path` as the last page of the view being left. */
export function lastPathCookie(leaving: View, path: string): string {
  const name = leaving === "student" ? LAST_PATH_COOKIE.student : LAST_PATH_COOKIE.work;
  return `${name}=${encodeURIComponent(path)}; path=/; max-age=${LAST_PATH_MAX_AGE}; samesite=lax`;
}

/** Reads a remembered path from a cookie value (encoded by lastPathCookie). */
export function decodeLastPath(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

export interface ViewSwitch {
  /** The view the shell shows now. */
  current: View;
  /** The staff member's work area (the switcher's second segment). */
  work: WorkView;
  studentHref: string;
  workHref: string;
  /** Things waiting for this staff member (receipts, reports). */
  badge: number;
}
