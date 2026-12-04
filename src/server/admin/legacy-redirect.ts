import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ADMIN_FACULTY_COOKIE, ADMIN_ROOT, legacyAdminRedirect } from "@/lib/faculty/paths";
import type { Params } from "@/lib/sessions/url";
import { requirePermission } from "@/server/auth";
import { getAllFaculties } from "@/server/faculties";

function toSearch(params: Params): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) search.append(key, v);
  }
  return search.toString();
}

/**
 * Decision A5: an old `/admin/structure` or `/admin/exams/…` URL opens the same page in the
 * admin's last faculty (`tq_admin_faculty`), else the first active faculty, else `/admin`.
 */
export async function redirectLegacyAdminPath(path: string, searchParams: Promise<Params>): Promise<never> {
  const [, params, cookieStore, faculties] = await Promise.all([
    requirePermission("admin.access"),
    searchParams,
    cookies(),
    getAllFaculties(),
  ]);
  const remembered = cookieStore.get(ADMIN_FACULTY_COOKIE)?.value;
  const faculty = faculties.find((f) => f.slug === remembered) ?? faculties.find((f) => f.isActive) ?? faculties[0];
  redirect((faculty && legacyAdminRedirect(path, toSearch(params), faculty.slug)) ?? ADMIN_ROOT);
}
