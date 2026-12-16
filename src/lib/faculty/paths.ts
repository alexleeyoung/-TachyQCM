// Student URLs carry the faculty: `/alger/dashboard`. Every student link is built here,
// never hard-coded. Pure: shared by the proxy, the server, client components and tests.

import { isValidFacultySlug } from "@/lib/faculty/slug";

/** Last faculty opened on this device (slug). Also stored in `User.lastFacultyId`. */
export const FACULTY_COOKIE = "tq_faculty";
export const FACULTY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Student sections under a faculty (`/<slug>/<section>/…`). Account pages (`/settings`) stay global. */
export const STUDENT_SECTIONS = ["dashboard", "sessions", "subscription", "favorites", "statistics", "comments", "questions", "profil"] as const;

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

/** The faculty travel splash is done waiting: the address is now a page of that faculty. */
export function arrivedAt(pathname: string, slug: string): boolean {
  return facultySlugOfPath(pathname) === slug;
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

function readCookie(cookieHeader: string, name: string): string | undefined {
  const match = cookieHeader.split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return match?.slice(name.length + 1) || undefined;
}

/** Reads the faculty cookie from `document.cookie`. */
export function readFacultyCookie(cookieHeader: string): string | undefined {
  return readCookie(cookieHeader, FACULTY_COOKIE);
}

// ------------------------------------------------------------
// Admin: `/admin/<slug>/…` (per faculty) next to the global `/admin/…` pages
// ------------------------------------------------------------

/** Last faculty an admin worked in on this device (cookie only, no DB column). */
export const ADMIN_FACULTY_COOKIE = "tq_admin_faculty";

export const ADMIN_ROOT = "/admin";

/** Global admin pages: static folders that win over `/admin/[faculty]`, never a faculty slug. */
export const ADMIN_GLOBAL_SECTIONS = ["faculties", "payments", "users", "audit"] as const;
/** Per-faculty sections whose old global URLs redirect (decision A5). */
export const ADMIN_LEGACY_SECTIONS = ["structure", "exams"] as const;

/** `adminFacultyPath("alger", "/exams")` → `/admin/alger/exams`; without a path, the faculty's admin home. */
export function adminFacultyPath(slug: string, path: string = "/"): string {
  return `${ADMIN_ROOT}${facultyPath(slug, path)}`;
}

/** The global faculty list (`/admin/faculties`). */
export const ADMIN_FACULTIES_PATH = `${ADMIN_ROOT}/faculties`;

/** A faculty's admin page, by id (decision A6: the slug can change while the faculty is empty). */
export function facultyAdminPagePath(id: string): string {
  return `${ADMIN_FACULTIES_PATH}/${encodeURIComponent(id)}`;
}

/** The faculty slug of an admin path (`/admin/oran/exams` → "oran"), null on `/admin` and the global pages. */
export function adminFacultySlugOfPath(pathname: string): string | null {
  const [root, slug] = firstSegments(pathname);
  if (root !== "admin" || !slug) return null;
  return isValidFacultySlug(slug) ? slug : null;
}

/**
 * Decision A5: an old `/admin/structure` or `/admin/exams[/…]` bookmark goes to the same page
 * in `facultySlug` (the cookie's faculty, else the first active one), keeping the query
 * without the old `?source=`. Null when the path isn't an old per-faculty admin URL.
 */
export function legacyAdminRedirect(pathname: string, search: string, facultySlug: string): string | null {
  const [root, section, ...rest] = firstSegments(pathname);
  if (root !== "admin" || !(ADMIN_LEGACY_SECTIONS as readonly string[]).includes(section ?? "")) return null;
  const params = new URLSearchParams(search);
  params.delete("source");
  const query = params.toString();
  return `${adminFacultyPath(facultySlug, `/${[section, ...rest].join("/")}`)}${query ? `?${query}` : ""}`;
}

/**
 * The admin page the view switcher opens from a student page in `studentSlug`: the last admin
 * page when it was in that faculty, else that faculty's admin home when it is the admin's
 * last faculty (`tq_admin_faculty`), else the faculty cards.
 */
export function adminSwitchTarget(remembered: string | undefined, adminCookieSlug: string | undefined, studentSlug: string): string {
  if (remembered && adminFacultySlugOfPath(remembered) === studentSlug) return remembered;
  if (adminCookieSlug === studentSlug) return adminFacultyPath(studentSlug);
  return ADMIN_ROOT;
}

// ------------------------------------------------------------
// Question workspace: `/redaction/<slug>/…` (sub admins in their assigned faculties)
// ------------------------------------------------------------

export const EDITOR_ROOT = "/redaction";

/** `editorFacultyPath("oran")` → `/redaction/oran`. */
export function editorFacultyPath(slug: string, path: string = "/"): string {
  return `${EDITOR_ROOT}${facultyPath(slug, path)}`;
}

/** The faculty slug of a workspace path (`/redaction/oran/…` → "oran"), null on `/redaction`. */
export function editorFacultySlugOfPath(pathname: string): string | null {
  const [root, slug] = firstSegments(pathname);
  if (root !== "redaction" || !slug) return null;
  return isValidFacultySlug(slug) ? slug : null;
}

/** Reads the admin faculty cookie from `document.cookie`. */
export function readAdminFacultyCookie(cookieHeader: string): string | undefined {
  return readCookie(cookieHeader, ADMIN_FACULTY_COOKIE);
}
