// Student URLs carry the faculty: `/alger/dashboard`. Every student link is built here,
// never hard-coded. Pure: shared by the proxy, the server, client components and tests.

import { isValidFacultySlug } from "@/lib/faculty/slug";

/** Last faculty opened on this device (slug). Also stored in `User.lastFacultyId`. */
export const FACULTY_COOKIE = "tq_faculty";
export const FACULTY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Student sections under a faculty (`/<slug>/<section>/…`). Account pages (`/settings`) stay global. */
export const STUDENT_SECTIONS = ["dashboard", "sessions", "subscription", "favorites", "statistics"] as const;

/** Resolves the student's home on the server (last faculty's dashboard, else the picker). */
export const CONTINUE_PATH = "/continue";
/** The faculty picker. */
export const PICKER_PATH = "/";

/** `/alger` + `/dashboard` → `/alger/dashboard`; `"/"` gives the faculty landing page. */
export function facultyPath(slug: string, path: string = "/"): string {
  const rest = path === "/" || path === "" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `/${slug}${rest}`;
}

function firstSegments(pathname: string): string[] {
  return pathname.split(/[?#]/)[0].split("/").filter(Boolean);
}

/** `{ slug, section }` when the path is a student page under a faculty, else null. */
export function parseStudentPath(pathname: string): { slug: string; section: string } | null {
  const [slug, section] = firstSegments(pathname);
  if (!slug || !section || !isValidFacultySlug(slug)) return null;
  return (STUDENT_SECTIONS as readonly string[]).includes(section) ? { slug, section } : null;
}

/** The faculty slug of any path under a faculty (`/oran`, `/oran/dashboard`), else null. */
export function facultySlugOfPath(pathname: string): string | null {
  const [slug] = firstSegments(pathname);
  return slug && isValidFacultySlug(slug) ? slug : null;
}

/** Old student URLs from before faculty spaces (`/dashboard`, `/sessions/…`). */
export function isLegacyStudentPath(pathname: string): boolean {
  const [first] = firstSegments(pathname);
  return Boolean(first) && (STUDENT_SECTIONS as readonly string[]).includes(first);
}

/**
 * Decision R3: an old bookmark goes to the same page in the last faculty (`tq_faculty`),
 * or to the picker without one. Null when the path isn't an old student URL.
 */
export function legacyStudentRedirect(pathname: string, search: string, cookieSlug: string | undefined): string | null {
  if (!isLegacyStudentPath(pathname)) return null;
  if (!cookieSlug || !isValidFacultySlug(cookieSlug)) return PICKER_PATH;
  return `${facultyPath(cookieSlug, pathname)}${search}`;
}

/**
 * Faculty switcher: the same page in the other faculty when it exists there
 * (dashboard → dashboard, builders, subscription); a session belongs to one
 * faculty, so it falls back to the dashboard. `?year=` is dropped (years differ).
 */
export function switchFacultyPath(pathname: string, toSlug: string): string {
  const parsed = parseStudentPath(pathname);
  if (!parsed) return facultyPath(toSlug, "/dashboard");
  const rest = firstSegments(pathname).slice(1);
  const isSession = rest[0] === "sessions" && rest[1] !== undefined && rest[1] !== "new";
  return facultyPath(toSlug, isSession ? "/dashboard" : `/${rest.join("/")}`);
}

/** Cookie string remembering the faculty on this device (client side). */
export function facultyCookie(slug: string): string {
  return `${FACULTY_COOKIE}=${slug}; path=/; max-age=${FACULTY_COOKIE_MAX_AGE}; samesite=lax`;
}

/** Reads the faculty cookie from `document.cookie`. */
export function readFacultyCookie(cookieHeader: string): string | undefined {
  const match = cookieHeader.split(/;\s*/).find((c) => c.startsWith(`${FACULTY_COOKIE}=`));
  return match?.slice(FACULTY_COOKIE.length + 1) || undefined;
}
