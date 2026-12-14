import { NextResponse, type NextRequest } from "next/server";

import { signOut } from "@/lib/auth";
import { CONTINUE_PATH } from "@/lib/faculty/paths";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { DELETED_LOGIN_PATH } from "@/lib/auth/session";
import { accountExists } from "@/server/active-session";
import { getSessionUser } from "@/server/auth";

/**
 * Signs out a token whose account was deleted (pages land here through `accountGone()`: a Server
 * Component can't clear the cookie). A GET anyone can link to, so it only signs out when the
 * account really is gone; a live account goes back to its home.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  if (await accountExists(user.id)) return NextResponse.redirect(new URL(CONTINUE_PATH, request.url));
  // Clears the session cookie, then throws Next's redirect (no session to release: the row is gone)
  await signOut({ redirectTo: DELETED_LOGIN_PATH });
  return NextResponse.redirect(new URL(DELETED_LOGIN_PATH, request.url));
}
