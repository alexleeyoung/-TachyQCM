import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { auth } from "@/lib/auth";
import type { Role } from "@/lib/auth/devices";
import { hasRole } from "@/lib/auth/roles";
import { homeFor } from "@/lib/auth/routes";
import { CONTINUE_PATH } from "@/lib/faculty/paths";
import { can, type Permission } from "@/lib/permissions";

export interface SessionUser {
  id: string;
  role: Role;
  deviceId: string;
}

/**
 * The signed-in user, or null (once per request).
 * `connection()` first: Auth.js calls `new Date()` to check the JWT expiry, which Cache Components
 * refuses during a prerender (headers/cookies alone don't mark the render as per-request).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  await connection();
  const session = await auth();
  if (!session?.user?.id) return null;
  return { id: session.user.id, role: session.user.role, deviceId: session.user.deviceId };
});

/** The signed-in user; redirects to /login otherwise. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** The signed-in user allowed to do `permission`; others go to their own home (sub admin → workspace). */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect(homeFor(user.role));
  return user;
}

/** The signed-in user with one of these roles; other users are sent to the dashboard. */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, roles)) redirect(CONTINUE_PATH);
  return user;
}
