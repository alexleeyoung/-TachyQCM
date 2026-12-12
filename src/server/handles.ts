import "server-only";

import { randomInt } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { HANDLE_ALPHABET, HANDLE_SUFFIX, makeHandle } from "@/lib/profile/rules";

// Comments part 6: every person who comments or edits their profile gets a handle, the id of
// their profile URL ("amine-7k2p9x"). Generated once, never the user id or the email.

function randomSuffix(): string {
  let out = "";
  for (let i = 0; i < HANDLE_SUFFIX; i++) out += HANDLE_ALPHABET[randomInt(HANDLE_ALPHABET.length)];
  return out;
}

/** The user's handle, created when missing (a collision on the unique index retries). */
export async function ensureHandle(userId: string): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { handle: true, name: true, displayName: true } });
  if (user.handle) return user.handle;
  for (let attempt = 0; attempt < 5; attempt++) {
    const handle = makeHandle(user.displayName ?? user.name, randomSuffix());
    try {
      const updated = await prisma.user.updateManyAndReturn({ where: { id: userId, handle: null }, data: { handle }, select: { handle: true } });
      if (updated[0]?.handle) return updated[0].handle;
      // Someone set it meanwhile (two first comments at once)
      const again = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { handle: true } });
      if (again.handle) return again.handle;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  throw new Error("Could not create a unique handle.");
}
