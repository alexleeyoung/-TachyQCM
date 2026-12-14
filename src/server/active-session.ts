import "server-only";

import type { CredentialsUserRow } from "@/lib/auth/credentials";
import type { Role } from "@/lib/auth/roles";
import { sessionStateOf, type SessionState } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

// One device at a time (students only, decision S2). The pure rules are in src/lib/auth/session.ts.

/** The account by email for the password check (login). */
export async function findCredentialsUser(email: string): Promise<CredentialsUserRow | null> {
  return prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, image: true, role: true, passwordHash: true },
  });
}

/**
 * Sign-in, in ONE statement: a student takes the account only while nobody holds it
 * (`active_session_id IS NULL`). Two logins at the same instant can't both claim it: the
 * second UPDATE waits for the first row lock, then sees the new value and claims nothing.
 * Staff never claim. Returns the current role and whether the claim succeeded, null when the
 * user is gone.
 */
export async function claimSessionAtSignIn(
  userId: string,
  sessionId: string,
  label: string,
): Promise<{ role: Role; claimed: boolean; verified: boolean } | null> {
  const rows = await prisma.$queryRaw<{ role: Role; claimed: number; verified: boolean }[]>`
    WITH u AS (
      SELECT id, role, email_verified FROM users WHERE id = ${userId}
    ), claim AS (
      UPDATE users SET active_session_id = ${sessionId}, active_session_at = now(), active_session_label = ${label}
      WHERE id = ${userId} AND role::text = 'USER' AND active_session_id IS NULL
      RETURNING id
    )
    SELECT u.role::text AS "role", (SELECT count(*) FROM claim)::int AS "claimed",
      (u.email_verified IS NOT NULL) AS "verified" FROM u`;
  const row = rows[0];
  return row ? { role: row.role, claimed: row.claimed > 0, verified: row.verified } : null;
}

/** "Continuer ici": this session becomes the account's one; any other session is now replaced. */
export async function takeOverSession(userId: string, sessionId: string, label: string): Promise<boolean> {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, role: "USER" },
    data: { activeSessionId: sessionId, activeSessionAt: new Date(), activeSessionLabel: label },
  });
  return count === 1;
}

/** The session that holds the account, for the confirm screen ("Android – Chrome · depuis …"). */
export async function getActiveSessionInfo(userId: string): Promise<{ label: string | null; since: Date | null } | null> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { activeSessionLabel: true, activeSessionAt: true },
  });
  return row ? { label: row.activeSessionLabel, since: row.activeSessionAt } : null;
}

/**
 * One primary-key read (students only): "active", "replaced" by a login on another device, or
 * "gone" (account deleted). Staff are always active here (decision S2): their pages re-read the role.
 */
export async function getSessionState(user: { id: string; role: Role; sessionId: string }): Promise<SessionState> {
  if (user.role !== "USER") return "active";
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { activeSessionId: true } });
  return sessionStateOf(user.role, user.sessionId, row);
}

/** Whether this token still holds the account (staff: always). */
export async function isActiveSession(user: { id: string; role: Role; sessionId: string }): Promise<boolean> {
  return (await getSessionState(user)) === "active";
}

/** One primary-key read: whether the account behind a token still exists (login / register / continue). */
export async function accountExists(userId: string): Promise<boolean> {
  return (await prisma.user.count({ where: { id: userId } })) === 1;
}

/** Logout: frees the account only if this session still holds it (a replaced device frees nothing). */
export async function releaseSession(userId: string, sessionId: string): Promise<void> {
  if (!sessionId) return;
  await prisma.user.updateMany({
    where: { id: userId, activeSessionId: sessionId },
    data: { activeSessionId: null, activeSessionAt: null, activeSessionLabel: null },
  });
}
