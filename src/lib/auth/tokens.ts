import { createHash, randomBytes } from "node:crypto";

// Email tokens: the raw token only travels in the email link; the database stores its SHA-256 hash.

export const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const RESEND_VERIFICATION_COOLDOWN_MS = 60 * 1000;

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type ResetTokenStatus = "valid" | "invalid" | "expired" | "used";

/** A reset token can be used once, before it expires. */
export function checkResetToken(
  row: { expiresAt: Date; usedAt: Date | null } | null,
  now: Date = new Date(),
): ResetTokenStatus {
  if (!row) return "invalid";
  if (row.usedAt) return "used";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  return "valid";
}

/** VerificationToken has no createdAt: it was created TTL before it expires. */
export function canResendVerification(expires: Date | null, now: Date = new Date()): boolean {
  if (!expires) return true;
  const createdAt = expires.getTime() - VERIFICATION_TOKEN_TTL_MS;
  return now.getTime() - createdAt >= RESEND_VERIFICATION_COOLDOWN_MS;
}
