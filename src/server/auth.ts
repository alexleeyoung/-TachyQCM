import "server-only";

import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { auth, signOut } from "@/lib/auth";
import { hasRole, type Role } from "@/lib/auth/roles";
import { homeFor } from "@/lib/auth/routes";
import { ACCOUNT_GONE_PATH, signedOutPath } from "@/lib/auth/session";
import { VERIFY_WAIT_PATH, needsEmailVerification } from "@/lib/auth/verification";
import { getSessionState } from "@/server/active-session";
import { CONTINUE_PATH } from "@/lib/faculty/paths";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { facultyAccessRedirect } from "@/lib/faculty/staff";
import { can, type Permission } from "@/lib/permissions";
import { getFacultyBySlug, type FacultySummary } from "@/server/faculties";
import { getStaffUser, type StaffUser } from "@/server/staff";
import { loadStaffAccess } from "@/server/staff-faculties";

export interface SessionUser {
  id: string;
  role: Role;
  /** This login's id; a student's must still be the account's `active_session_id` (checked in writing actions). */
  sessionId: string;
  /** Email confirmed (from the token). An unverified student only reaches the waiting screen. */
  verified: boolean;
}

export interface PendingSession {
  id: string;
  pendingSince: number;
}

const readSession = cache(async () => {
  await connection();
  return auth();
});

/**
 * The signed-in user, or null (once per request). A login waiting on /login/confirm counts as
 * signed out here. Reads the token only: no database query on page loads (decision S1).
 * `connection()` first: Auth.js calls `new Date()` to check the JWT expiry, which Cache Components
 * refuses during a prerender (headers/cookies alone don't mark the render as per-request).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await readSession();
  if (!session?.user?.id || session.user.status !== "active") return null;
  return {
    id: session.user.id,
    role: session.user.role,
    sessionId: session.user.sessionId,
    verified: session.user.verified,
  };
});

/** A login waiting to take the account from another device (/login/confirm), or null. */
export async function getPendingSession(): Promise<PendingSession | null> {
  const session = await readSession();
  if (!session?.user?.id || session.user.status !== "pending" || !session.user.pendingSince) return null;
  return { id: session.user.id, pendingSince: session.user.pendingSince };
}

/** The signed-in user, verified or not; redirects to /login otherwise. Only for the verification screens. */
export async function requireSignedIn(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * The signed-in user; redirects to /login otherwise. A student whose email isn't confirmed goes
 * to the waiting screen (the proxy does it first for pages; this also covers Server Actions).
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await requireSignedIn();
  if (needsEmailVerification(user.role, user.verified)) redirect(VERIFY_WAIT_PATH);
  return user;
}

/**
 * Writing actions of a student (answer, create a session, redeem a code…): a session replaced by
 * a login on another device is signed out here (cookie cleared → /login?reason=replaced), so it
 * can't keep writing while waiting for the 60 s client check. One primary-key read, only on
 * clicks, never on page loads; none for staff (decision S2).
 */
export async function assertActiveSession(user: SessionUser): Promise<void> {
  const state = await getSessionState(user);
  if (state === "active") return;
  const target = signedOutPath(state);
  await signOut({ redirectTo: target });
  redirect(target);
}

/**
 * The token's account was deleted (a page read its row and found nothing): sign it out through
 * the route handler (pages can't clear cookies), which lands on /login?reason=deleted.
 */
export function accountGone(): never {
  redirect(ACCOUNT_GONE_PATH);
}

/** The staff shell's menu data; a deleted account is signed out. */
export async function requireStaffUser(userId: string): Promise<StaffUser> {
  return (await getStaffUser(userId)) ?? accountGone();
}

/** `requireUser` + `assertActiveSession`, for a writing action that has nothing to run alongside the check. */
export async function requireActiveUser(): Promise<SessionUser> {
  const user = await requireUser();
  await assertActiveSession(user);
  return user;
}

/**
 * Role and faculties of a staff member, read from the database once per request: staff pages
 * use the current role, so a demoted sub admin loses access on their next staff page.
 */
const getStaffAccess = cache((userId: string) => loadStaffAccess(userId));

/**
 * The signed-in user allowed to do `permission`; others go to their own home (sub admin → workspace).
 * A staff token's role is re-read from the database; a student token is not (a promoted student
 * gets the new role at their next login).
 */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  let role = user.role;
  if (role !== "USER") {
    const access = await getStaffAccess(user.id);
    // No row: the account was deleted (a plain /login redirect looped: the token is still valid)
    if (!access) accountGone();
    role = access.role;
  }
  if (!can(role, permission)) redirect(homeFor(role));
  return { ...user, role };
}

/**
 * Faculties this staff member works on (decision F4): every faculty for admins, the
 * `StaffFaculty` rows for sub admins, none for students. Once per request.
 */
export const getStaffFacultyIds = cache(async (userId: string, role: Role): Promise<string[]> => {
  if (role === "USER") return [];
  return (await getStaffAccess(userId))?.facultyIds ?? [];
});

/**
 * A staff page inside a faculty (`/redaction/<slug>/…`): the role must have `permission`
 * AND work on that faculty. Refused users go to their workspace (sub admin), the faculty
 * cards (admin) or their own home; an unknown slug is a 404.
 */
export async function requireFacultyAccess(
  permission: Permission,
  facultySlug: string,
): Promise<{ user: SessionUser; faculty: FacultySummary }> {
  const session = await requireUser();
  const faculty = isValidFacultySlug(facultySlug) ? await getFacultyBySlug(facultySlug) : null;
  if (!faculty) notFound();
  const access = session.role === "USER" ? null : await getStaffAccess(session.id);
  if (session.role !== "USER" && !access) accountGone();
  const user = { ...session, role: access?.role ?? session.role };
  const target = facultyAccessRedirect(user.role, permission, faculty.id, access?.facultyIds ?? []);
  if (target) redirect(target);
  return { user, faculty };
}

/** The signed-in user with one of these roles; other users are sent to the dashboard. */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, roles)) redirect(CONTINUE_PATH);
  return user;
}
