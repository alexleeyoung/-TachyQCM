import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";

import { isProtectedRoute, staffAreaRedirect } from "@/lib/auth/routes";
import { FACULTY_COOKIE, legacyStudentRedirect } from "@/lib/faculty/paths";

/**
 * Base Auth.js config, shared by the proxy and src/lib/auth.ts.
 * No Prisma and no bcrypt here: the proxy imports this file and must stay light.
 */
// Google verifies email ownership, so an existing email/password account is linked
// automatically. The signIn callback (auth.ts) refuses unverified Google emails.
export const googleProvider = Google({ allowDangerousEmailAccountLinking: true });

export const authConfig = {
  providers: [
    googleProvider,
    // Placeholder: the real authorize (database + bcrypt) is in src/lib/auth.ts
    Credentials({ authorize: () => null }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // Proxy route protection. A convenience only: pages and actions check again on the server.
    authorized({ auth, request: { nextUrl, cookies } }) {
      const { pathname } = nextUrl;
      // No database here: the last faculty comes from its cookie only
      const lastFaculty = cookies.get(FACULTY_COOKIE)?.value;
      // Decision R3: old bookmarks (/dashboard, /sessions/…) → same page in the last faculty, else the picker
      const legacy = legacyStudentRedirect(pathname, nextUrl.search, lastFaculty);
      if (legacy) return Response.redirect(new URL(legacy, nextUrl));
      if (!isProtectedRoute(pathname)) return true;
      if (!auth?.user) {
        // Relative callbackUrl (Auth.js's default is an absolute URL)
        const login = new URL("/login", nextUrl);
        login.searchParams.set("callbackUrl", `${pathname}${nextUrl.search}`);
        return Response.redirect(login);
      }
      // /admin is admin only (sub admins go to their workspace), /redaction is staff only
      const redirectTo = staffAreaRedirect(pathname, auth.user.role, lastFaculty);
      if (redirectTo) return Response.redirect(new URL(redirectTo, nextUrl));
      return true;
    },
    // Light version: copies the fields from the token. The full version (device check,
    // role refresh) is in auth.ts.
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "USER";
        token.deviceId = user.deviceId;
      }
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id;
      session.user.role = token.role ?? "USER";
      session.user.deviceId = token.deviceId ?? "";
      return session;
    },
  },
} satisfies NextAuthConfig;
