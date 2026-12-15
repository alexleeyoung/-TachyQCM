import "server-only";

import { randomUUID } from "node:crypto";

import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";

import { authConfig, googleProvider } from "@/lib/auth.config";
import { verifyCredentials } from "@/lib/auth/credentials";
import { describeSession, isTakeoverRequest, isTokenUsable, statusAfterClaim } from "@/lib/auth/session";
import { isVerificationRefresh } from "@/lib/auth/verification";
import { prisma } from "@/lib/prisma";
import { dropUnprovenCredentials, isEmailVerified } from "@/server/account";
import { claimSessionAtSignIn, findCredentialsUser, isActiveSession, takeOverSession } from "@/server/active-session";
import { emailKey, ipEmailKey, minutesUntil, rateLimitedCode } from "@/lib/rate-limit";
import { checkRateLimits, clientIp } from "@/server/rate-limit";

/** The code carries the wait in minutes ("RateLimited:7"), read back by the login form's action. */
export class RateLimitedError extends CredentialsSignin {
  constructor(minutes: number) {
    super();
    this.code = rateLimitedCode(minutes);
  }
}

async function sessionLabel(): Promise<string> {
  return describeSession((await headers()).get("user-agent"));
}

export const { auth, handlers, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers: [
    googleProvider,
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        const email = typeof credentials.email === "string" ? credentials.email.trim().toLowerCase() : "";
        // Per IP + email, and per email from any IP (password guessing spread over many IPs)
        const limited = await checkRateLimits([
          ["login", ipEmailKey(clientIp(request.headers), email)],
          ["login-email", emailKey(email)],
        ]);
        if (!limited.success) throw new RateLimitedError(minutesUntil(limited.reset));

        const result = await verifyCredentials(credentials, {
          findUserByEmail: findCredentialsUser,
          comparePassword: (password, hash) => bcrypt.compare(password, hash),
        });
        return result.ok ? result.user : null;
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,

    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      // Only verified Google emails: required for the automatic account linking
      if (profile?.email_verified !== true || typeof profile.email !== "string") return false;
      // Runs before the link: an unconfirmed account with this email loses the password nobody proved
      await dropUnprovenCredentials(profile.email);
      return true;
    },

    async jwt({ token, user, account, trigger, session }) {
      const now = Date.now();

      // Sign-in (password or Google): a new session id; a student takes the account only if
      // nobody holds it, else the token waits on /login/confirm (pending)
      if (user?.id) {
        const sid = randomUUID();
        const claim = await claimSessionAtSignIn(user.id, sid, await sessionLabel());
        if (!claim) return null;
        const status = statusAfterClaim(claim.role, claim.claimed);
        // Google verified the address (the signIn event stores emailVerified right after this callback)
        const verified = claim.verified || account?.provider === "google";
        return {
          ...token,
          id: user.id,
          role: claim.role,
          sid,
          status,
          pendingSince: status === "pending" ? now : undefined,
          verified,
        };
      }

      if (!isTokenUsable(token, now)) return null;

      // The verification link was clicked (refreshVerificationAction): trust the database, not the request
      // A student token that no longer holds the account is signed out instead (e.g. a password
      // dropped when the owner linked Google: that login must not become verified)
      if (trigger === "update" && isVerificationRefresh(session) && token.verified !== true) {
        const current = { id: token.id!, role: token.role!, sessionId: token.sid! };
        const [active, verified] = await Promise.all([isActiveSession(current), isEmailVerified(token.id!)]);
        if (!active) return null;
        return { ...token, verified };
      }

      // "Continuer ici" (takeOverSessionAction → unstable_update): this session takes the account
      if (trigger === "update" && isTakeoverRequest(session) && token.status === "pending") {
        const taken = await takeOverSession(token.id!, token.sid!, await sessionLabel());
        if (!taken) return null;
        return { ...token, status: "active", pendingSince: undefined };
      }

      // No database read here (decision S1): a replaced token is caught by the client check
      // and the student's writing actions
      return token;
    },
  },
  events: {
    // Google sign-in: verified email, and name / picture from the profile when missing
    async signIn({ user, account, profile }) {
      if (account?.provider !== "google" || !user.id) return;
      const current = await prisma.user.findUnique({
        where: { id: user.id },
        select: { name: true, image: true, emailVerified: true },
      });
      if (!current) return;
      const data: { name?: string; image?: string; emailVerified?: Date } = {};
      if (!current.name && typeof profile?.name === "string") data.name = profile.name;
      if (!current.image && typeof profile?.picture === "string") data.image = profile.picture;
      if (!current.emailVerified) data.emailVerified = new Date();
      if (Object.keys(data).length > 0) await prisma.user.update({ where: { id: user.id }, data });
    },
  },
});
