import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { LOGIN_PATH } from "@/lib/auth/routes";
import { ACCOUNT_GONE_PATH } from "@/lib/auth/session";
import { accountExists } from "@/server/active-session";
import { CONTINUE_PATH, FACULTY_COOKIE, PICKER_PATH, facultyPath } from "@/lib/faculty/paths";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { canEnterFaculty } from "@/server/access";
import { getSessionUser } from "@/server/auth";
import { getFacultyBySlug, getLastFaculty } from "@/server/faculties";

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
  // A deleted account's token (also reached from /register): signed out, not sent into the app
  if (!(await accountExists(user.id))) return NextResponse.redirect(new URL(ACCOUNT_GONE_PATH, request.url));

  const cookieSlug = (await cookies()).get(FACULTY_COOKIE)?.value;
  let slug: string | null = null;
  if (cookieSlug && isValidFacultySlug(cookieSlug)) {
    // A hidden faculty still counts for its subscribers (A8)
    const faculty = await getFacultyBySlug(cookieSlug);
    if (faculty && (await canEnterFaculty(user, faculty))) slug = cookieSlug;
  }
  if (!slug) {
    const last = await getLastFaculty(user.id);
    if (last && (await canEnterFaculty(user, last))) slug = last.slug;
  }

  return NextResponse.redirect(new URL(slug ? facultyPath(slug, "/dashboard") : PICKER_PATH, request.url));
}
