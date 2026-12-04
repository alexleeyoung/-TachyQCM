"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";

import { adminFacultyPath, facultyPath } from "@/lib/faculty/paths";
import type { FacultyRef } from "@/types/faculty";

const FacultyContext = createContext<FacultyRef | null>(null);

/** The faculty of the URL (`/[faculty]/…`), resolved on the server by the faculty layout. */
export function FacultyProvider({ faculty, children }: { faculty: FacultyRef; children: ReactNode }) {
  return <FacultyContext.Provider value={faculty}>{children}</FacultyContext.Provider>;
}

export function useFaculty(): FacultyRef {
  const faculty = useContext(FacultyContext);
  if (!faculty) throw new Error("useFaculty must be used inside <FacultyProvider> (under /[faculty])");
  return faculty;
}

/** Builds student links in the current faculty: `path("/dashboard")` → `/alger/dashboard`. */
export function useFacultyPath(): (path: string) => string {
  const { slug } = useFaculty();
  return useCallback((path: string) => facultyPath(slug, path), [slug]);
}

/** Admin panel (`/admin/[faculty]/…`): `path("/exams")` → `/admin/alger/exams`. */
export function useAdminFacultyPath(): (path?: string) => string {
  const { slug } = useFaculty();
  return useCallback((path: string = "/") => adminFacultyPath(slug, path), [slug]);
}
