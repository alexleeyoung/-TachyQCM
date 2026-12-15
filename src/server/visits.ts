import "server-only";

import { cache } from "react";

import { homeFacultyOf } from "@/lib/faculty/access";
import { buildVisitableFaculties } from "@/lib/faculty/visits";
import { prisma } from "@/lib/prisma";
import type { VisitableFaculty } from "@/types/faculty";

// Visits across faculties as the student sees them (cross-faculty part 2). Kept apart from
// faculties.ts (no Next import) so the check scripts can call it.

/**
 * Visible faculties a student can open, with each open level and where it comes from
 * (direct, Résidanat, visit), principal faculty first. Two queries started together, no
 * `use cache` (per user); React `cache` per request. Empty for staff: they open faculties
 * by their role, not by visits.
 */
export const getVisitableFaculties = cache(async (userId: string): Promise<VisitableFaculty[]> => {
  const now = new Date();
  const [user, faculties] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        // Every subscription: the first one ever names the principal faculty
        subscriptions: {
          select: { facultyYearId: true, startsAt: true, expiresAt: true, createdAt: true, facultyYear: { select: { facultyId: true } } },
        },
      },
    }),
    prisma.faculty.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        fullName: true,
        code: true,
        color: true,
        emblemKey: true,
        isActive: true,
        years: {
          orderBy: { studyYear: { sortOrder: "asc" } },
          select: {
            id: true,
            facultyId: true,
            studyYearId: true,
            isActive: true,
            studyYear: { select: { slug: true, name: true, unlocksAllYears: true } },
          },
        },
      },
    }),
  ]);
  if (!user || user.role !== "USER") return [];

  return buildVisitableFaculties({
    faculties: faculties.map((f) => ({
      id: f.id,
      slug: f.slug,
      name: f.name,
      fullName: f.fullName,
      code: f.code,
      color: f.color,
      emblemKey: f.emblemKey,
      isActive: f.isActive,
    })),
    years: faculties.flatMap((f) =>
      f.years.map((y) => ({
        id: y.id,
        facultyId: y.facultyId,
        studyYearId: y.studyYearId,
        isActive: y.isActive,
        unlocksAllYears: y.studyYear.unlocksAllYears,
        slug: y.studyYear.slug,
        name: y.studyYear.name,
      })),
    ),
    subscriptions: user.subscriptions,
    principalFacultyId: homeFacultyOf(user.subscriptions.map((s) => ({ facultyId: s.facultyYear.facultyId, createdAt: s.createdAt }))),
    now,
  });
});

/**
 * Home faculty of each user (faculty of their first subscription ever, `homeFacultyOf`),
 * with its name: the "Visiteur · Oran" comment tag. One query for a whole comment page.
 */
export async function getHomeFaculties(userIds: string[]): Promise<Map<string, { id: string; name: string }>> {
  const homes = new Map<string, { id: string; name: string }>();
  if (userIds.length === 0) return homes;
  const rows = await prisma.subscription.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, createdAt: true, facultyYear: { select: { faculty: { select: { id: true, name: true } } } } },
  });
  const byUser = new Map<string, typeof rows>();
  for (const r of rows) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);
  for (const [userId, list] of byUser) {
    const id = homeFacultyOf(list.map((r) => ({ facultyId: r.facultyYear.faculty.id, createdAt: r.createdAt })));
    const faculty = list.find((r) => r.facultyYear.faculty.id === id)?.facultyYear.faculty;
    if (faculty) homes.set(userId, faculty);
  }
  return homes;
}
