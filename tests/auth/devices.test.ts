import { describe, expect, it } from "vitest";

import { describeDevice, isDeviceAllowed, isValidDeviceId } from "@/lib/auth/devices";

describe("isDeviceAllowed", () => {
  const base = { role: "USER" as const, maxDevices: 2, isKnownDevice: false };

  it("allows a new device under the limit", () => {
    expect(isDeviceAllowed({ ...base, deviceCount: 1 })).toBe(true);
  });

  it("refuses a new device at the limit", () => {
    expect(isDeviceAllowed({ ...base, deviceCount: 2 })).toBe(false);
  });

  it("always allows a known device", () => {
    expect(isDeviceAllowed({ ...base, isKnownDevice: true, deviceCount: 2 })).toBe(true);
  });

  it("respects a custom maxDevices", () => {
    expect(isDeviceAllowed({ ...base, maxDevices: 3, deviceCount: 2 })).toBe(true);
  });

  it.each(["ADMIN", "SUB_ADMIN"] as const)("has no limit for %s", (role) => {
    expect(isDeviceAllowed({ ...base, role, deviceCount: 10 })).toBe(true);
  });
});

describe("isValidDeviceId", () => {
  it("accepts a UUID and rejects anything else", () => {
    expect(isValidDeviceId(crypto.randomUUID())).toBe(true);
    expect(isValidDeviceId("")).toBe(false);
    expect(isValidDeviceId("<script>")).toBe(false);
    expect(isValidDeviceId(undefined)).toBe(false);
  });
});

describe("describeDevice", () => {
  it("names an Android Chrome device", () => {
    const ua = "Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
    expect(describeDevice(ua)).toEqual({ deviceName: "Android – Chrome", platform: "ANDROID" });
  });

  it("names an iPhone Safari device", () => {
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1";
    expect(describeDevice(ua)).toEqual({ deviceName: "iPhone – Safari", platform: "IOS" });
  });

  it("falls back for a missing user agent", () => {
    expect(describeDevice(null)).toEqual({ deviceName: "Appareil – Navigateur", platform: "WEB" });
  });
});
