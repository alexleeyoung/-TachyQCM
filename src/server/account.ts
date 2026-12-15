import "server-only";

import bcrypt from "bcryptjs";

import {
  RESET_TOKEN_TTL_MS,
  VERIFICATION_TOKEN_TTL_MS,
  canResendVerification,
  checkResetToken,
  generateToken,
  hashToken,
  type ResetTokenStatus,
} from "@/lib/auth/tokens";
import { hasUnprovenPassword } from "@/lib/auth/google-link";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  sendGoogleOnlyEmail,
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "@/server/email";

const BCRYPT_ROUNDS = 12;

/** Whether the user confirmed their email (needed to redeem a code or send a receipt). */
export async function isEmailVerified(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { emailVerified: true } });
  return user?.emailVerified != null;
}

/**
 * Google sign-in with a verified address (called before Auth.js links the account): an
 * unconfirmed account with that email loses its password, its active session, its reset links
 * and its confirmation links (see `hasUnprovenPassword`). The password is only cleared while the
 * email is still unconfirmed. Returns whether a password was dropped.
 */
export async function dropUnprovenCredentials(email: string): Promise<boolean> {
  const address = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: address },
    select: { id: true, emailVerified: true, passwordHash: true },
  });
  if (!user || !hasUnprovenPassword(user)) return false;
  const [cleared] = await prisma.$transaction([
    prisma.user.updateMany({
      where: { id: user.id, emailVerified: null, passwordHash: { not: null } },
      data: { passwordHash: null, activeSessionId: null, activeSessionAt: null, activeSessionLabel: null },
    }),
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    prisma.verificationToken.deleteMany({ where: { identifier: address } }),
  ]);
  return cleared.count === 1;
}

/** The account's email (rate-limit keys of the email-sending actions); null for a deleted account. */
export async function getAccountEmail(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user?.email ?? null;
}

// ------------------------------------------------------------
// Registration
// ------------------------------------------------------------

/** Creates a student account. Returns false when the email is already used. */
export async function createUserWithPassword(input: { name: string; email: string; password: string }): Promise<boolean> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  try {
    await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash, role: "USER" },
      select: { id: true },
    });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

// ------------------------------------------------------------
// Email verification (VerificationToken stores the token's SHA-256 hash)
// ------------------------------------------------------------

/** Replaces any previous token and emails the new link. False when the email couldn't be sent. */
export async function startEmailVerification(email: string, next?: string): Promise<boolean> {
  const token = generateToken();
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier: email } }),
    prisma.verificationToken.create({
      data: { identifier: email, token: hashToken(token), expires: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS) },
    }),
  ]);
  return sendVerificationEmail(email, token, next);
}

export type ResendResult = "sent" | "already_verified" | "too_soon" | "failed";

/** "Renvoyer l'email" (waiting screen, banner, admin): at most once per minute. */
export async function resendEmailVerification(userId: string, next?: string): Promise<ResendResult> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (user.emailVerified) return "already_verified";
  const latest = await prisma.verificationToken.findFirst({
    where: { identifier: user.email },
    orderBy: { expires: "desc" },
    select: { expires: true },
  });
  if (!canResendVerification(latest?.expires ?? null)) return "too_soon";
  return (await startEmailVerification(user.email, next)) ? "sent" : "failed";
}

export interface VerificationStatus {
  email: string;
  verified: boolean;
  /** "none" when no link is waiting (expired or never sent): the screen asks to send a new one. */
  link: "valid" | "none";
}

/** The waiting screen: the address the link went to, and whether that link can still be used. */
export async function getVerificationStatus(userId: string): Promise<VerificationStatus | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (!user) return null;
  const valid = await prisma.verificationToken.count({
    where: { identifier: user.email, expires: { gt: new Date() } },
  });
  return { email: user.email, verified: user.emailVerified != null, link: valid > 0 ? "valid" : "none" };
}

export type ChangeEmailResult = "sent" | "failed" | "taken" | "same" | "already_verified";

/**
 * "Changer d'email" (typo at registration): only while the address isn't confirmed. The old
 * address's links stop working; a new link goes to the new one.
 */
export async function changeUnverifiedEmail(userId: string, newEmail: string, next?: string): Promise<ChangeEmailResult> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (user.emailVerified) return "already_verified";
  if (user.email === newEmail) return "same";
  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId, emailVerified: null }, data: { email: newEmail } }),
      prisma.verificationToken.deleteMany({ where: { identifier: user.email } }),
    ]);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "taken";
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return "already_verified";
    throw error;
  }
  return (await startEmailVerification(newEmail, next)) ? "sent" : "failed";
}

export type VerifyEmailResult = "verified" | "invalid" | "expired";

/**
 * Idempotent: the page is often loaded more than once with the same link (the action that
 * refreshes the login cookie re-renders it, mail apps open links to scan them), so the clicked
 * link is kept and opening it again once the address is confirmed still says "verified". The
 * account's other links are deleted; a confirmed account never uses its links again.
 */
export async function verifyEmailToken(token: string): Promise<VerifyEmailResult> {
  const row = await prisma.verificationToken.findUnique({
    where: { token: hashToken(token) },
    select: { identifier: true, token: true, expires: true },
  });
  if (!row) return "invalid";
  const user = await prisma.user.findUnique({ where: { email: row.identifier }, select: { emailVerified: true } });
  if (!user) return "invalid";
  if (user.emailVerified) return "verified";
  if (row.expires.getTime() <= Date.now()) {
    await prisma.verificationToken.delete({ where: { token: row.token } });
    return "expired";
  }
  await prisma.$transaction([
    prisma.user.updateMany({ where: { email: row.identifier, emailVerified: null }, data: { emailVerified: new Date() } }),
    prisma.verificationToken.deleteMany({ where: { identifier: row.identifier, token: { not: row.token } } }),
  ]);
  return "verified";
}

// ------------------------------------------------------------
// Password reset (PasswordResetToken stores the token's SHA-256 hash)
// ------------------------------------------------------------

/** Only the latest link works: the account's earlier unused links are deleted with the new one's creation. */
async function issueResetToken(userId: string, email: string, kind: "reset" | "setup"): Promise<void> {
  const token = generateToken();
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
    }),
  ]);
  await sendPasswordResetEmail(email, token, kind);
}

/** Always behaves the same for the caller: nothing tells whether the email exists. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!user) return;
  if (!user.passwordHash) {
    await sendGoogleOnlyEmail(email);
    return;
  }
  await issueResetToken(user.id, email, "reset");
}

/** /settings/password for a Google-only account: emails a link to create a first password. */
export async function requestPasswordSetup(userId: string): Promise<"sent" | "has-password" | "missing"> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
  if (!user) return "missing";
  if (user.passwordHash) return "has-password";
  await issueResetToken(userId, user.email, "setup");
  return "sent";
}

export interface PasswordStatus {
  email: string;
  hasPassword: boolean;
  hasGoogle: boolean;
}

export async function getPasswordStatus(userId: string): Promise<PasswordStatus | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true, accounts: { where: { provider: "google" }, select: { id: true }, take: 1 } },
  });
  if (!user) return null;
  return { email: user.email, hasPassword: user.passwordHash != null, hasGoogle: user.accounts.length > 0 };
}

/** P4: never blocks the change itself. */
async function notifyPasswordChanged(email: string, when: Date): Promise<void> {
  try {
    await sendPasswordChangedEmail(email, when);
  } catch (error) {
    console.error("[password] changed email failed", error);
  }
}

export type ChangePasswordOutcome = "ok" | "wrong-current" | "no-password" | "missing";

/**
 * /settings/password. The account stays signed in on this device (decision P2): the active
 * session isn't touched. Pending reset links are dropped, since they were for the old password.
 */
export async function changePassword(userId: string, current: string, next: string): Promise<ChangePasswordOutcome> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
  if (!user) return "missing";
  if (!user.passwordHash) return "no-password";
  if (!(await bcrypt.compare(current, user.passwordHash))) return "wrong-current";

  const passwordHash = await bcrypt.hash(next, BCRYPT_ROUNDS);
  const now = new Date();
  const changed = await prisma.$transaction(async (tx) => {
    // Compare-and-set on the hash read above: a change made meanwhile wins, this one is refused
    const updated = await tx.user.updateMany({ where: { id: userId, passwordHash: user.passwordHash }, data: { passwordHash } });
    if (updated.count !== 1) return false;
    await tx.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
    return true;
  });
  if (!changed) return "wrong-current";
  await notifyPasswordChanged(user.email, now);
  return "ok";
}

export async function getResetTokenStatus(token: string): Promise<ResetTokenStatus> {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiresAt: true, usedAt: true },
  });
  return checkResetToken(row);
}

/**
 * Sets the new password, marks the token used, drops the account's other unused links and frees
 * the account (the device holding it is logged out). `email` is set on success (login prefill).
 */
export async function resetPassword(token: string, password: string): Promise<{ status: ResetTokenStatus; email?: string }> {
  const tokenHash = hashToken(token);
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  const status = checkResetToken(row);
  if (status !== "valid" || !row) return { status };

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const now = new Date();
  const email = await prisma.$transaction(async (tx) => {
    // Atomic claim: two submits of the same link can't both succeed
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return null;
    await tx.passwordResetToken.deleteMany({ where: { userId: row.userId, usedAt: null } });
    // Frees the account: the device that held it is logged out at its next check
    const user = await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash, activeSessionId: null, activeSessionAt: null, activeSessionLabel: null },
      select: { email: true },
    });
    return user.email;
  });
  if (!email) return { status: "used" };
  await notifyPasswordChanged(email, now);
  return { status: "valid", email };
}
