import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { LOGIN_PATH } from "@/lib/auth/routes";
import { CONTINUE_PATH, FACULTY_COOKIE, PICKER_PATH, facultyPath } from "@/lib/faculty/paths";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { getSessionUser } from "@/server/auth";
import { getFacultyBySlug, getLastFacultySlug } from "@/server/faculties";

/**
 * A student's home (decision R2): the last faculty's dashboard (cookie first, then
 * `User.lastFacultyId` on a new device), else the faculty picker. Default target after
 * login and of the "student" side of the view switcher.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    const login = new URL(LOGIN_PATH, request.url);
    login.searchParams.set("callbackUrl", CONTINUE_PATH);
    return NextResponse.redirect(login);
  }

  const cookieSlug = (await cookies()).get(FACULTY_COOKIE)?.value;
  let slug: string | null = null;
  if (cookieSlug && isValidFacultySlug(cookieSlug) && (await getFacultyBySlug(cookieSlug))?.isActive) slug = cookieSlug;
  slug ??= await getLastFacultySlug(user.id);

  return NextResponse.redirect(new URL(slug ? facultyPath(slug, "/dashboard") : PICKER_PATH, request.url));
}
