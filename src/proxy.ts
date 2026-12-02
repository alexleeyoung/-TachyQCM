import NextAuth from "next-auth";

import { authConfig } from "@/lib/auth.config";

// Only the light config (no Prisma, no bcrypt). Route rules are in the `authorized` callback.
// A plain default export: Next's build doesn't detect a destructured `proxy` export.
export default NextAuth(authConfig).auth;

export const config = {
  // Skip Auth.js routes, webhooks, Next internals and static files
  matcher: ["/((?!api/auth|api/webhooks|_next/static|_next/image|favicon.ico|seed/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml)$).*)"],
};
