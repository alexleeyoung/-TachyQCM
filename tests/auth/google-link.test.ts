import { describe, expect, it } from "vitest";

import { hasUnprovenPassword } from "@/lib/auth/google-link";

describe("hasUnprovenPassword", () => {
  it("is true only for an unconfirmed account with a password", () => {
    expect(hasUnprovenPassword({ emailVerified: null, passwordHash: "$2b$12$hash" })).toBe(true);
  });

  it("keeps the password of a confirmed account", () => {
    expect(hasUnprovenPassword({ emailVerified: new Date(), passwordHash: "$2b$12$hash" })).toBe(false);
  });

  it("has nothing to drop without a password or an account", () => {
    expect(hasUnprovenPassword({ emailVerified: null, passwordHash: null })).toBe(false);
    expect(hasUnprovenPassword(null)).toBe(false);
  });
});
