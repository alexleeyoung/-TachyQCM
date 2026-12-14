import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";

import { isProtectedRoute, staffAreaRedirect } from "@/lib/auth/routes";
import { isTokenUsable, pendingRedirect } from "@/lib/auth/session";
import { needsEmailVerification, verificationRedirect } from "@/lib/auth/verification";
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
    authorized({ auth, request }) {
      const { nextUrl, cookies } = request;
      const { pathname } = nextUrl;
      // No database here: the last faculty comes from its cookie only
      const lastFaculty = cookies.get(FACULTY_COOKIE)?.value;
      // Decision R3: old bookmarks (/dashboard, /sessions/…) → same page in the last faculty, else the picker
      const legacy = legacyStudentRedirect(pathname, nextUrl.search, lastFaculty);
      if (legacy) return Response.redirect(new URL(legacy, nextUrl));
      // Account in use elsewhere: nothing but the confirm page until the student chooses
      if (auth?.user?.status === "pending") {
        // Server Actions post to the URL in the address bar, which can still be the login's
        // target (/alger/dashboard): let them through, the server treats a pending token as
        // signed out except for the confirm page's two actions
        if (request.method === "POST" && request.headers.has("next-action")) return true;
        const confirm = pendingRedirect(pathname, nextUrl.search);
        return confirm ? Response.redirect(new URL(confirm, nextUrl)) : true;
      }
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
      // Email not confirmed yet: student and account pages wait on "Vérifie ta boîte mail"
      if (needsEmailVerification(auth.user.role, auth.user.verified)) {
        const wait = verificationRedirect(pathname, nextUrl.search);
        if (wait) return Response.redirect(new URL(wait, nextUrl));
      }
      return true;
    },
    // Light version (proxy): reads the token only. Sign-in and takeover are in auth.ts.
    jwt({ token }) {
      return isTokenUsable(token, Date.now()) ? token : null;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id;
      session.user.role = token.role ?? "USER";
      session.user.sessionId = token.sid ?? "";
      session.user.status = token.status ?? "active";
      session.user.pendingSince = token.pendingSince;
      session.user.verified = token.verified === true;
      return session;
    },
  },
} satisfies NextAuthConfig;
