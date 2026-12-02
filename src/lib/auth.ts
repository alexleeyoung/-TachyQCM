import "server-only";

import { randomUUID } from "node:crypto";

import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { cookies, headers } from "next/headers";

import { authConfig, googleProvider } from "@/lib/auth.config";
import { verifyCredentials } from "@/lib/auth/credentials";
import { DEVICE_COOKIE, DEVICE_RECHECK_MS, isValidDeviceId } from "@/lib/auth/devices";
import { prisma } from "@/lib/prisma";
import { canSignInFromDevice, countDevices, registerDevice, revalidateDeviceSession } from "@/server/devices";
import { clientIp, rateLimit } from "@/server/rate-limit";

/** ?error=CredentialsSignin&code=DeviceLimit, or thrown from signIn() in the login action. */
export class DeviceLimitError extends CredentialsSignin {
  code = "DeviceLimit";
}

export class RateLimitedError extends CredentialsSignin {
  code = "RateLimited";
}

function cookieValue(cookieHeader: string | null, name: string): string {
  const match = cookieHeader?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : "";
}

/** deviceId from the tq_device cookie (Google flow); a new one if missing so the session still gets a device row. */
async function deviceIdFromCookie(): Promise<string> {
  const value = (await cookies()).get(DEVICE_COOKIE)?.value;
  return isValidDeviceId(value) ? value : randomUUID();
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers: [
    googleProvider,
    Credentials({
      credentials: { email: {}, password: {}, deviceId: {} },
      async authorize(credentials, request) {
        const email = typeof credentials.email === "string" ? credentials.email.trim().toLowerCase() : "";
        if (!(await rateLimit("login", `${clientIp(request.headers)}:${email}`))) throw new RateLimitedError();

        const cookieDevice = cookieValue(request.headers.get("cookie"), DEVICE_COOKIE);
        const result = await verifyCredentials(credentials, isValidDeviceId(cookieDevice) ? cookieDevice : "", {
          findUserByEmail: (e) =>
            prisma.user.findUnique({
              where: { email: e },
              select: { id: true, name: true, email: true, image: true, role: true, passwordHash: true, maxDevices: true },
            }),
          comparePassword: (password, hash) => bcrypt.compare(password, hash),
          countDevices,
        });
        if (result.ok) return result.user;
        if (result.reason === "device_limit") throw new DeviceLimitError();
        return null;
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,

    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      // Only verified Google emails: required for the automatic account linking
      if (profile?.email_verified !== true || typeof profile.email !== "string") return false;
      const allowed = await canSignInFromDevice(profile.email.toLowerCase(), await deviceIdFromCookie());
      return allowed ? true : "/login?error=DeviceLimit";
    },

    async jwt({ token, user }) {
      const now = Date.now();

      // Sign-in: user is the authorize() result or the adapter's database user (Google)
      if (user?.id) {
        const deviceId = user.deviceId || (await deviceIdFromCookie());
        const [dbUser, userAgent] = await Promise.all([
          prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { role: true } }),
          headers().then((h) => h.get("user-agent")),
        ]);
        await registerDevice(user.id, deviceId, userAgent);
        return { ...token, id: user.id, role: dbUser.role, deviceId, checkedAt: now };
      }

      if (!token.id || !token.deviceId) return null;

      // Every 5 minutes: the device must still exist (removed device → logged out); refresh the role
      if (!token.checkedAt || now - token.checkedAt > DEVICE_RECHECK_MS) {
        const check = await revalidateDeviceSession(token.id, token.deviceId);
        if (!check) return null;
        return { ...token, role: check.role, checkedAt: now };
      }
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
