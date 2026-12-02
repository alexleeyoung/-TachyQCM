import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "@/lib/auth";
import type { Role } from "@/lib/auth/devices";
import { hasRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";

export interface SessionUser {
  id: string;
  role: Role;
  deviceId: string;
}

/** The signed-in user, or null (once per request). Reads the session cookie, so the render is dynamic. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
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

/** The signed-in user with one of these roles; other users are sent to the dashboard. */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, roles)) redirect("/dashboard");
  return user;
}

/** Whether the user confirmed their email (needed to redeem a code or pay). */
export async function isEmailVerified(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { emailVerified: true } });
  return user?.emailVerified != null;
}
