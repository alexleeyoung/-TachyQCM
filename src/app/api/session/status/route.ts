import { NextResponse } from "next/server";

import { claimsSession, type SessionStatusResponse } from "@/lib/auth/session";
import { isActiveSession } from "@/server/active-session";
import { getSessionUser } from "@/server/auth";

/** Client check of the student shells (every 60 s while visible): one primary-key read, students only. */
export async function GET() {
  const user = await getSessionUser();
  const body: SessionStatusResponse =
    user && claimsSession(user.role) ? { ok: await isActiveSession(user), watch: true } : { ok: true, watch: false };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
