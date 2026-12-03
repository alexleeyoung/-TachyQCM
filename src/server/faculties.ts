import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { prisma } from "@/lib/prisma";

/**
 * Cache tag of the faculty list and faculty lookups. Admin faculty changes (part 4)
 * must expire it: `updateTag(FACULTIES_CACHE_TAG)` in Server Actions.
 */
export const FACULTIES_CACHE_TAG = "faculties";

export interface FacultySummary {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  code: string;
  color: string;
  emblemKey: string | null;
  isActive: boolean;
}

const FACULTY_SELECT = {
  id: true,
  slug: true,
  name: true,
  fullName: true,
  code: true,
  color: true,
  emblemKey: true,
  isActive: true,
} as const;

/** Active faculties in picker order (no cache). */
export function loadActiveFaculties(): Promise<FacultySummary[]> {
  return prisma.faculty.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: FACULTY_SELECT,
  });
}

export async function getActiveFaculties(): Promise<FacultySummary[]> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG);
  cacheLife("hours");
  return loadActiveFaculties();
}

/** One faculty by its URL slug, active or not (no cache). */
export function loadFacultyBySlug(slug: string): Promise<FacultySummary | null> {
  return prisma.faculty.findUnique({ where: { slug }, select: FACULTY_SELECT });
}

export async function getFacultyBySlug(slug: string): Promise<FacultySummary | null> {
  "use cache";
  cacheTag(FACULTIES_CACHE_TAG);
  cacheLife("hours");
  return loadFacultyBySlug(slug);
}

/** Slug of the faculty every existing row was attached to by the migration. */
export const DEFAULT_FACULTY_SLUG = "alger";

/**
 * TEMPORARY. TODO(faculty-2): remove once the faculty comes from the URL
 * (`/[faculty]/…`). Until then every page works on Alger.
 */
export async function getDefaultFaculty(): Promise<FacultySummary> {
  const faculty = await getFacultyBySlug(DEFAULT_FACULTY_SLUG);
  if (!faculty) throw new Error(`Default faculty "${DEFAULT_FACULTY_SLUG}" is missing`);
  return faculty;
}

/** Same, without Next's cache (scripts). TODO(faculty-2): remove with getDefaultFaculty. */
export async function loadDefaultFaculty(): Promise<FacultySummary> {
  const faculty = await loadFacultyBySlug(DEFAULT_FACULTY_SLUG);
  if (!faculty) throw new Error(`Default faculty "${DEFAULT_FACULTY_SLUG}" is missing`);
  return faculty;
}
