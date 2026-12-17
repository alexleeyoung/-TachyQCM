import { NextResponse } from "next/server";

import { claimsSession, type SessionStatusResponse } from "@/lib/auth/session";
import { getSessionState } from "@/server/active-session";
import { getSessionUser } from "@/server/auth";
import { unreadCount } from "@/server/notifications";
import { pendingActivationCount } from "@/server/subscription-notifications";

/**
 * Client check of the student shells (every 60 s while visible): one primary-key read, students
 * only, plus the bell's unread count (one indexed count, comments part 4). `gone`: the account
 * was deleted (the client shows its own message, not "another device").
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user || !claimsSession(user.role)) {
    return NextResponse.json({ ok: true, watch: false } satisfies SessionStatusResponse, { headers: { "Cache-Control": "no-store" } });
  }
  const [state, unread, activations] = await Promise.all([getSessionState(user), unreadCount(user.id), pendingActivationCount(user.id)]);
  const body: SessionStatusResponse =
    state === "gone" ? { ok: false, gone: true, watch: true } : { ok: state === "active", watch: true, unread, activations };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
