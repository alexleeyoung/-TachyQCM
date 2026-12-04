import "server-only";

import { randomUUID } from "node:crypto";

import { describeDevice, isDeviceAllowed, type Platform, type Role } from "@/lib/auth/devices";
import type { CredentialsUserRow } from "@/lib/auth/credentials";
import { prisma } from "@/lib/prisma";

/** The account by email with its device count and this device, in ONE query (login). */
export async function findUserWithDevices(email: string, deviceId: string): Promise<CredentialsUserRow | null> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      passwordHash: true,
      maxDevices: true,
      _count: { select: { devices: true } },
      devices: { where: { deviceId }, select: { id: true } },
    },
  });
  if (!user) return null;
  const { _count, devices, ...row } = user;
  return { ...row, devices: { total: _count.devices, isKnown: devices.length > 0 } };
}

/** Whether a user (looked up by email) may sign in from this device. Unknown emails are new accounts: allowed. */
export async function canSignInFromDevice(email: string, deviceId: string): Promise<boolean> {
  const user = await findUserWithDevices(email, deviceId);
  if (!user) return true;
  return isDeviceAllowed({
    role: user.role,
    maxDevices: user.maxDevices,
    isKnownDevice: user.devices.isKnown,
    deviceCount: user.devices.total,
  });
}

/**
 * On sign-in, in ONE statement: creates the device row only while the account is under its
 * limit (students; staff are unlimited), or refreshes lastSeenAt of a known device. The
 * count and the insert can't be split by a second sign-in at the same instant.
 * Returns the user's current role, or null when the device was refused (or the user is gone).
 */
export async function registerDevice(
  userId: string,
  deviceId: string,
  userAgent: string | null,
): Promise<{ role: Role } | null> {
  const { deviceName, platform } = describeDevice(userAgent);
  const rows = await prisma.$queryRaw<{ role: Role; registered: number }[]>`
    WITH u AS (
      SELECT id, role, max_devices FROM users WHERE id = ${userId}
    ), ins AS (
      INSERT INTO user_devices (id, user_id, device_id, device_name, platform, last_seen_at, created_at)
      SELECT ${randomUUID()}, u.id, ${deviceId}, ${deviceName}, ${platform}::"Platform", now(), now()
      FROM u
      WHERE u.role::text <> 'USER'
         OR EXISTS (SELECT 1 FROM user_devices d WHERE d.user_id = u.id AND d.device_id = ${deviceId})
         OR (SELECT count(*) FROM user_devices d WHERE d.user_id = u.id) < u.max_devices
      ON CONFLICT (user_id, device_id) DO UPDATE SET last_seen_at = now()
      RETURNING id
    )
    SELECT u.role::text AS "role", (SELECT count(*) FROM ins)::int AS "registered" FROM u`;
  const row = rows[0];
  return row && row.registered > 0 ? { role: row.role } : null;
}

/**
 * Periodic session re-check: the user's current role if the device still exists,
 * null when the device was removed (or the user deleted) → the session ends.
 */
export async function revalidateDeviceSession(userId: string, deviceId: string): Promise<{ role: Role } | null> {
  // One round trip: refresh lastSeenAt and read the role; no row = device removed
  const rows = await prisma.$queryRaw<{ role: Role }[]>`
    UPDATE user_devices d SET last_seen_at = now()
    FROM users u
    WHERE d.user_id = ${userId} AND d.device_id = ${deviceId} AND u.id = d.user_id
    RETURNING u.role::text AS "role"`;
  return rows[0] ?? null;
}

export interface DeviceListItem {
  id: string;
  deviceId: string;
  deviceName: string | null;
  platform: Platform;
  lastSeenAt: Date;
}

export async function listDevices(userId: string): Promise<DeviceListItem[]> {
  return prisma.userDevice.findMany({
    where: { userId },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, deviceId: true, deviceName: true, platform: true, lastSeenAt: true },
  });
}

/** Removes one of the user's own devices. Returns the removed deviceId (null if it wasn't theirs). */
export async function removeDevice(userId: string, id: string): Promise<string | null> {
  const device = await prisma.userDevice.findFirst({ where: { id, userId }, select: { deviceId: true } });
  if (!device) return null;
  await prisma.userDevice.delete({ where: { id } });
  return device.deviceId;
}

/** Frees the slot of the device signing out. */
export async function removeDeviceById(userId: string, deviceId: string): Promise<void> {
  await prisma.userDevice.deleteMany({ where: { userId, deviceId } });
}
