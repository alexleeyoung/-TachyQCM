import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/prisma";

const DEFAULT_DEV_USER_EMAIL = "demo@tachyqcm.test";

/**
 * Id of the logged-in user.
 *
 * TODO(auth): replace with the Auth.js session. Until auth exists, development
 * uses the seeded account in DEV_USER_EMAIL (default demo@, a student, never an
 * admin: admin views come later). Production refuses to run without auth.
 */
export const getCurrentUserId = cache(async (): Promise<string> => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Authentification non configurée.");
  }

  const email = process.env.DEV_USER_EMAIL || DEFAULT_DEV_USER_EMAIL;
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) {
    throw new Error(`Utilisateur de développement introuvable (${email}). Lance \`npm run seed:demo\`.`);
  }
  return user.id;
});
