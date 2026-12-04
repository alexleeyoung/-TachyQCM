import "server-only";

import { cache } from "react";

import type { Role } from "@/lib/auth/devices";
import { isStaff } from "@/lib/auth/roles";
import { accessibleFacultyYearIds } from "@/lib/faculty/access";
import { prisma } from "@/lib/prisma";

/**
 * Faculty years of ONE faculty the user can open (Business Rules → Access, decision F3).
 * - Students: years of their active subscriptions (even hidden ones); a Résidanat
 *   subscription in this faculty unlocks all its active years. Nothing from other faculties.
 * - Admins open every active year; sub admins those of their assigned faculties.
 * Rules in src/lib/faculty/access.ts (pure, tested).
 */
export const getAccessibleFacultyYearIds = cache(async (userId: string, facultyId: string): Promise<string[]> => {
  const now = new Date();
  const [user, facultyYears] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        staffFaculties: { select: { facultyId: true } },
        subscriptions: {
          // A renewal starts at the current expiry: a future period doesn't count until it starts
          where: { startsAt: { lte: now }, expiresAt: { gt: now }, facultyYear: { facultyId } },
          select: {
            facultyYear: {
              select: { id: true, facultyId: true, isActive: true, studyYear: { select: { unlocksAllYears: true } } },
            },
          },
        },
      },
    }),
    prisma.facultyYear.findMany({
      where: { facultyId },
      select: { id: true, facultyId: true, isActive: true, studyYear: { select: { unlocksAllYears: true } } },
    }),
  ]);
  if (!user) return [];

  const flat = (y: (typeof facultyYears)[number]) => ({
    id: y.id,
    facultyId: y.facultyId,
    isActive: y.isActive,
    unlocksAllYears: y.studyYear.unlocksAllYears,
  });
  return accessibleFacultyYearIds({
    role: user.role,
    facultyId,
    staffFacultyIds: user.staffFaculties.map((s) => s.facultyId),
    subscribedYears: user.subscriptions.map((s) => flat(s.facultyYear)),
    facultyYears: facultyYears.map(flat),
  });
});

/**
 * Whether the user may enter a faculty's student pages: any active faculty; a hidden one
 * (decision A8) only for staff and for students with a running subscription there.
 */
export async function canEnterFaculty(
  user: { id: string; role: Role } | null,
  faculty: { id: string; isActive: boolean },
): Promise<boolean> {
  if (faculty.isActive) return true;
  if (!user) return false;
  if (isStaff(user.role)) return true;
  return (await getAccessibleFacultyYearIds(user.id, faculty.id)).length > 0;
}

/** Whether the user can open this faculty year (its own faculty's rules). */
export async function canOpenFacultyYear(userId: string, facultyYearId: string): Promise<boolean> {
  const year = await prisma.facultyYear.findUnique({ where: { id: facultyYearId }, select: { facultyId: true } });
  if (!year) return false;
  return (await getAccessibleFacultyYearIds(userId, year.facultyId)).includes(facultyYearId);
}
