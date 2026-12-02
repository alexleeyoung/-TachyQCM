// Device-limit rules (Business Rules → Device limit). Pure functions: the database
// work lives in src/server/devices.ts.

export const DEVICE_COOKIE = "tq_device";
/** How often the jwt callback re-checks that the device still exists. */
export const DEVICE_RECHECK_MS = 5 * 60 * 1000;

export type Role = "ADMIN" | "SUB_ADMIN" | "USER";
export type Platform = "ANDROID" | "IOS" | "WEB";

export interface DeviceCheckInput {
  role: Role;
  maxDevices: number;
  /** Whether this user already has a row for this deviceId. */
  isKnownDevice: boolean;
  /** Number of devices the user already has. */
  deviceCount: number;
}

/** A known device is always allowed; a new one only while under the limit. Staff has no limit. */
export function isDeviceAllowed({ role, maxDevices, isKnownDevice, deviceCount }: DeviceCheckInput): boolean {
  if (role !== "USER") return true;
  if (isKnownDevice) return true;
  return deviceCount < maxDevices;
}

/** Device ids are client-generated UUIDs; anything else is ignored. */
export function isValidDeviceId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f-]{16,64}$/i.test(value);
}

/** Simple user-agent parse for the device list, e.g. "Android – Chrome". */
export function describeDevice(userAgent: string | null | undefined): { deviceName: string; platform: Platform } {
  const ua = userAgent ?? "";
  const platform: Platform = /android/i.test(ua) ? "ANDROID" : /iphone|ipad|ipod/i.test(ua) ? "IOS" : "WEB";

  const os = /android/i.test(ua)
    ? "Android"
    : /iphone/i.test(ua)
      ? "iPhone"
      : /ipad/i.test(ua)
        ? "iPad"
        : /windows/i.test(ua)
          ? "Windows"
          : /mac os/i.test(ua)
            ? "Mac"
            : /linux/i.test(ua)
              ? "Linux"
              : "Appareil";

  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /opr\/|opera/i.test(ua)
      ? "Opera"
      : /samsungbrowser/i.test(ua)
        ? "Samsung Internet"
        : /firefox|fxios/i.test(ua)
          ? "Firefox"
          : /chrome|crios/i.test(ua)
            ? "Chrome"
            : /safari/i.test(ua)
              ? "Safari"
              : "Navigateur";

  return { deviceName: `${os} – ${browser}`, platform };
}
