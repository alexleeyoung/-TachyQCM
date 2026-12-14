import type { DefaultSession } from "next-auth";

import type { Role } from "@/lib/auth/roles";
import type { SessionStatus } from "@/lib/auth/session";

declare module "next-auth" {
  /** Returned by Credentials `authorize` (and the adapter for Google). */
  interface User {
    role?: Role;
  }

  interface Session {
    user: {
      id: string;
      role: Role;
      /** Random id of this login; the account's `active_session_id` must match it (students). */
      sessionId: string;
      /** "pending" while a student must confirm taking the account from another device. */
      status: SessionStatus;
      pendingSince?: number;
      /** Email confirmed (read at sign-in, refreshed once the link is clicked). */
      verified: boolean;
    } & DefaultSession["user"];
  }
}

// next-auth/jwt re-exports this interface from @auth/core, so augment it there
declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    sid?: string;
    status?: SessionStatus;
    /** When the pending login started (ms); it expires after 10 minutes. */
    pendingSince?: number;
    /** Email confirmed: an unverified student only reaches the waiting screen. */
    verified?: boolean;
  }
}
