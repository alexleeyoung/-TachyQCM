import "server-only";

import { cache } from "react";

import type { Role } from "@/lib/auth/roles";
import { isStaff } from "@/lib/auth/roles";
import { facultyAccess, type AccessYear, type FacultyYearAccess } from "@/lib/faculty/access";
import { prisma } from "@/lib/prisma";

const YEAR_SELECT = {
  id: true,
  facultyId: true,
  studyYearId: true,
  isActive: true,
  studyYear: { select: { unlocksAllYears: true } },
} as const;

function flat(y: {
  id: string;
  facultyId: string;
  studyYearId: string;
  isActive: boolean;
  studyYear: { unlocksAllYears: boolean };
}): AccessYear {
  return {
    id: y.id,
    facultyId: y.facultyId,
    studyYearId: y.studyYearId,
    isActive: y.isActive,
    unlocksAllYears: y.studyYear.unlocksAllYears,
  };
}

/**
 * Faculty years of ONE faculty the user can open, with the reason (Business Rules → Access).
 * - Students: years of their running subscriptions here (even hidden ones); a Résidanat
 *   subscription here unlocks all its active years; a running subscription to a level in
 *   another faculty opens the same level here when it is visible (visit, cross-faculty part 1).
 * - Admins open every active year; sub admins those of their assigned faculties.
 * Rules in src/lib/faculty/access.ts (pure, tested).
 */
export const getFacultyAccess = cache(async (userId: string, facultyId: string): Promise<FacultyYearAccess[]> => {
  const now = new Date();
  const [user, faculty] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        staffFaculties: { select: { facultyId: true } },
        subscriptions: {
          // A renewal starts at the current expiry: a future period doesn't count until it starts.
          // Every faculty: a subscription elsewhere can open the same level here.
          where: { startsAt: { lte: now }, expiresAt: { gt: now } },
          select: { facultyYear: { select: YEAR_SELECT } },
        },
      },
    }),
    prisma.faculty.findUnique({
      where: { id: facultyId },
      select: { isActive: true, years: { select: YEAR_SELECT } },
    }),
  ]);
  if (!user || !faculty) return [];

  return facultyAccess({
    role: user.role,
    facultyId,
    facultyActive: faculty.isActive,
    staffFacultyIds: user.staffFaculties.map((s) => s.facultyId),
    subscribedYears: user.subscriptions.map((s) => flat(s.facultyYear)),
    facultyYears: faculty.years.map(flat),
  });
});

/** Ids of the faculty years of ONE faculty the user can open (see `getFacultyAccess`). */
export const getAccessibleFacultyYearIds = cache(async (userId: string, facultyId: string): Promise<string[]> =>
  (await getFacultyAccess(userId, facultyId)).map((a) => a.id),
);

/**
 * Whether the user may enter a faculty's student pages: any active faculty; a hidden one
 * (decision A8) only for staff and for students with a running subscription there
 * (a hidden faculty gets no visits, V3).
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
