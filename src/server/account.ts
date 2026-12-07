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
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { sendGoogleOnlyEmail, sendPasswordResetEmail, sendVerificationEmail } from "@/server/email";

const BCRYPT_ROUNDS = 12;

/** Whether the user confirmed their email (needed to redeem a code or send a receipt). */
export async function isEmailVerified(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { emailVerified: true } });
  return user?.emailVerified != null;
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

/** Replaces any previous token and emails the new link. */
export async function startEmailVerification(email: string): Promise<void> {
  const token = generateToken();
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier: email } }),
    prisma.verificationToken.create({
      data: { identifier: email, token: hashToken(token), expires: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS) },
    }),
  ]);
  await sendVerificationEmail(email, token);
}

export type ResendResult = "sent" | "already_verified" | "too_soon";

/** "Renvoyer l'email" on the dashboard banner: at most once per minute. */
export async function resendEmailVerification(userId: string): Promise<ResendResult> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (user.emailVerified) return "already_verified";
  const latest = await prisma.verificationToken.findFirst({
    where: { identifier: user.email },
    orderBy: { expires: "desc" },
    select: { expires: true },
  });
  if (!canResendVerification(latest?.expires ?? null)) return "too_soon";
  await startEmailVerification(user.email);
  return "sent";
}

export type VerifyEmailResult = "verified" | "invalid" | "expired";

export async function verifyEmailToken(token: string): Promise<VerifyEmailResult> {
  const row = await prisma.verificationToken.findUnique({
    where: { token: hashToken(token) },
    select: { identifier: true, token: true, expires: true },
  });
  if (!row) return "invalid";
  if (row.expires.getTime() <= Date.now()) {
    await prisma.verificationToken.delete({ where: { token: row.token } });
    return "expired";
  }
  await prisma.$transaction([
    prisma.user.updateMany({ where: { email: row.identifier, emailVerified: null }, data: { emailVerified: new Date() } }),
    prisma.verificationToken.deleteMany({ where: { identifier: row.identifier } }),
  ]);
  return "verified";
}

// ------------------------------------------------------------
// Password reset (PasswordResetToken stores the token's SHA-256 hash)
// ------------------------------------------------------------

/** Always behaves the same for the caller: nothing tells whether the email exists. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!user) return;
  if (!user.passwordHash) {
    await sendGoogleOnlyEmail(email);
    return;
  }
  const token = generateToken();
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
  });
  await sendPasswordResetEmail(email, token);
}

export async function getResetTokenStatus(token: string): Promise<ResetTokenStatus> {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiresAt: true, usedAt: true },
  });
  return checkResetToken(row);
}

/** Sets the new password, marks the token used and frees the account (the device holding it is logged out). */
export async function resetPassword(token: string, password: string): Promise<ResetTokenStatus> {
  const tokenHash = hashToken(token);
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  const status = checkResetToken(row);
  if (status !== "valid" || !row) return status;

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    // Atomic claim: two submits of the same link can't both succeed
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return "used";
    // Frees the account: the device that held it is logged out at its next check
    await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash, activeSessionId: null, activeSessionAt: null, activeSessionLabel: null },
    });
    return "valid";
  });
}
