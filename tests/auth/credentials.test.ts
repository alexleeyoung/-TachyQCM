import bcrypt from "bcryptjs";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { verifyCredentials, type CredentialsDeps, type CredentialsUserRow } from "@/lib/auth/credentials";

const DEVICE = "0f8e4c2a-1b3d-4e5f-9a7b-6c5d4e3f2a1b";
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
    maxDevices: 2,
    ...overrides,
  };
}

function deps(row: CredentialsUserRow | null, devices = { total: 0, isKnown: false }): CredentialsDeps {
  return {
    findUserByEmail: vi.fn(async () => row),
    comparePassword: (password, hash) => bcrypt.compare(password, hash),
    countDevices: vi.fn(async () => devices),
  };
}

const input = { email: "Amine@TachyQCM.test", password: "12345678a", deviceId: DEVICE };

describe("verifyCredentials", () => {
  it("signs in with the correct password and returns the device id", async () => {
    const d = deps(user());
    const result = await verifyCredentials(input, "", d);
    expect(result).toEqual({ ok: true, user: expect.objectContaining({ id: "u1", role: "USER", deviceId: DEVICE }) });
    expect(d.findUserByEmail).toHaveBeenCalledWith("amine@tachyqcm.test");
  });

  it("refuses a wrong password with the generic reason", async () => {
    expect(await verifyCredentials({ ...input, password: "mauvais123" }, "", deps(user()))).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("refuses an unknown email with the same generic reason", async () => {
    expect(await verifyCredentials(input, "", deps(null))).toEqual({ ok: false, reason: "invalid" });
  });

  it("refuses a Google-only account (no password) with the same generic reason", async () => {
    expect(await verifyCredentials(input, "", deps(user({ passwordHash: null })))).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("refuses a third device", async () => {
    expect(await verifyCredentials(input, "", deps(user(), { total: 2, isKnown: false }))).toEqual({
      ok: false,
      reason: "device_limit",
    });
  });

  it("accepts an already registered device at the limit", async () => {
    const result = await verifyCredentials(input, "", deps(user(), { total: 2, isKnown: true }));
    expect(result.ok).toBe(true);
  });

  it("uses the cookie device id when the form field is empty", async () => {
    const result = await verifyCredentials({ ...input, deviceId: "" }, DEVICE, deps(user()));
    expect(result.ok && result.user.deviceId).toBe(DEVICE);
  });

  it("doesn't apply the device limit to staff", async () => {
    const d = deps(user({ role: "ADMIN" }), { total: 5, isKnown: false });
    expect((await verifyCredentials(input, "", d)).ok).toBe(true);
    expect(d.countDevices).not.toHaveBeenCalled();
  });
});
