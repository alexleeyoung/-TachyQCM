import { describe, expect, it } from "vitest";

import {
  RESET_TOKEN_TTL_MS,
  VERIFICATION_TOKEN_TTL_MS,
  canResendVerification,
  checkResetToken,
  generateToken,
  hashToken,
} from "@/lib/auth/tokens";

const now = new Date("2026-12-02T12:00:00Z");
const inOneHour = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

describe("reset tokens", () => {
  it("is valid before expiry and unused", () => {
    expect(checkResetToken({ expiresAt: inOneHour, usedAt: null }, now)).toBe("valid");
  });

  it("is expired once the hour has passed", () => {
    expect(checkResetToken({ expiresAt: new Date(now.getTime() - 1), usedAt: null }, now)).toBe("expired");
    expect(checkResetToken({ expiresAt: now, usedAt: null }, now)).toBe("expired");
  });

  it("can only be used once", () => {
    expect(checkResetToken({ expiresAt: inOneHour, usedAt: new Date(now.getTime() - 1000) }, now)).toBe("used");
  });

  it("is invalid when unknown", () => {
    expect(checkResetToken(null, now)).toBe("invalid");
  });

  it("stores only a hash: same token → same hash, different from the token", () => {
    const token = generateToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(generateToken()).not.toBe(token);
  });
});

describe("canResendVerification", () => {
  const createdAt = (msAgo: number) => new Date(now.getTime() - msAgo + VERIFICATION_TOKEN_TTL_MS);

  it("allows a first email", () => {
    expect(canResendVerification(null, now)).toBe(true);
  });

  it("refuses within a minute of the last email", () => {
    expect(canResendVerification(createdAt(30_000), now)).toBe(false);
  });

  it("allows after a minute", () => {
    expect(canResendVerification(createdAt(61_000), now)).toBe(true);
  });
});
