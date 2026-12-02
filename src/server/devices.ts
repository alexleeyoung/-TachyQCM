import "server-only";

import { describeDevice, isDeviceAllowed, type Platform, type Role } from "@/lib/auth/devices";
import { prisma } from "@/lib/prisma";

/** Device count of a user, and whether this deviceId is already one of them. */
export async function countDevices(userId: string, deviceId: string): Promise<{ total: number; isKnown: boolean }> {
  const [total, known] = await Promise.all([
    prisma.userDevice.count({ where: { userId } }),
    prisma.userDevice.findUnique({ where: { userId_deviceId: { userId, deviceId } }, select: { id: true } }),
  ]);
  return { total, isKnown: known !== null };
}

/** Whether a user (looked up by email) may sign in from this device. Unknown emails are new accounts: allowed. */
export async function canSignInFromDevice(email: string, deviceId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, maxDevices: true } });
  if (!user) return true;
  const { total, isKnown } = await countDevices(user.id, deviceId);
  return isDeviceAllowed({ role: user.role, maxDevices: user.maxDevices, isKnownDevice: isKnown, deviceCount: total });
}

/** Creates the device row on sign-in, or refreshes lastSeenAt when it already exists. */
export async function registerDevice(userId: string, deviceId: string, userAgent: string | null): Promise<void> {
  const { deviceName, platform } = describeDevice(userAgent);
  await prisma.userDevice.upsert({
    where: { userId_deviceId: { userId, deviceId } },
    create: { userId, deviceId, deviceName, platform },
    update: { lastSeenAt: new Date() },
  });
}

/**
 * Periodic session re-check: the user's current role if the device still exists,
 * null when the device was removed (or the user deleted) → the session ends.
 */
export async function revalidateDeviceSession(userId: string, deviceId: string): Promise<{ role: Role } | null> {
  const device = await prisma.userDevice.findUnique({
    where: { userId_deviceId: { userId, deviceId } },
    select: { id: true, user: { select: { role: true } } },
  });
  if (!device) return null;
  await prisma.userDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
  return { role: device.user.role };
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
