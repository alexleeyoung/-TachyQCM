"use client";

import { useEffect } from "react";

import { rememberAdminFacultyAction, rememberFacultyAction } from "@/actions/faculties";
import { readAdminFacultyCookie, readFacultyCookie } from "@/lib/faculty/paths";

/**
 * Puts the faculty color on <html> too, so portals (menus, drawers, toasts) use it.
 * The faculty wrapper carries `data-faculty-color` from the first paint; this only extends it.
 */
export function FacultyColor({ color }: { color: string }) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.facultyColor = color;
    return () => {
      delete root.dataset.facultyColor;
    };
  }, [color]);
  return null;
}

/**
 * Remembers the faculty when the student enters one other than the remembered one
 * (`tq_faculty` cookie + `User.lastFacultyId`): one write per change, never per page.
 */
export function RememberFaculty({ slug }: { slug: string }) {
  useEffect(() => {
    if (readFacultyCookie(document.cookie) === slug) return;
    rememberFacultyAction(slug).catch(() => {
      // Not critical: the next visit tries again
    });
  }, [slug]);
  return null;
}

/** Same for the admin panel (`/admin/<slug>/…`): the `tq_admin_faculty` cookie only. */
export function RememberAdminFaculty({ slug }: { slug: string }) {
  useEffect(() => {
    if (readAdminFacultyCookie(document.cookie) === slug) return;
    rememberAdminFacultyAction(slug).catch(() => {
      // Not critical: the next visit tries again
    });
  }, [slug]);
  return null;
}
