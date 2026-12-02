import type { DefaultSession } from "next-auth";

import type { Role } from "@/lib/auth/devices";

declare module "next-auth" {
  /** Returned by Credentials `authorize` (and the adapter for Google). */
  interface User {
    role?: Role;
    deviceId?: string;
  }

  interface Session {
    user: {
      id: string;
      role: Role;
      deviceId: string;
    } & DefaultSession["user"];
  }
}

// next-auth/jwt re-exports this interface from @auth/core, so augment it there
declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    deviceId?: string;
    /** Last time the device and role were re-checked against the database (ms). */
    checkedAt?: number;
  }
}
