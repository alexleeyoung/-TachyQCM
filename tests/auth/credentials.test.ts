import bcrypt from "bcryptjs";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { verifyCredentials, type CredentialsDeps, type CredentialsUserRow } from "@/lib/auth/credentials";

let passwordHash: string;

beforeAll(async () => {
  passwordHash = await bcrypt.hash("12345678a", 4); // low cost: tests only
});

function user(overrides: Partial<CredentialsUserRow> = {}): CredentialsUserRow {
  return {
    id: "u1",
    name: "Amine",
    email: "amine@tachyqcm.test",
    image: null,
    role: "USER",
    passwordHash,
    ...overrides,
  };
}

function deps(row: CredentialsUserRow | null): CredentialsDeps {
  return {
    findUserByEmail: vi.fn(async () => row),
    comparePassword: (password, hash) => bcrypt.compare(password, hash),
  };
}

const input = { email: "Amine@TachyQCM.test", password: "12345678a" };

describe("verifyCredentials", () => {
  it("signs in with the correct password (email normalised)", async () => {
    const d = deps(user());
    const result = await verifyCredentials(input, d);
    expect(result).toEqual({ ok: true, user: expect.objectContaining({ id: "u1", role: "USER" }) });
    expect(d.findUserByEmail).toHaveBeenCalledWith("amine@tachyqcm.test");
  });

  it("refuses a wrong password with the generic reason", async () => {
    expect(await verifyCredentials({ ...input, password: "mauvais123" }, deps(user()))).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("refuses an unknown email with the same generic reason", async () => {
    expect(await verifyCredentials(input, deps(null))).toEqual({ ok: false, reason: "invalid" });
  });

  it("refuses a Google-only account (no password) with the same generic reason", async () => {
    expect(await verifyCredentials(input, deps(user({ passwordHash: null })))).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
