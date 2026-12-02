import { config } from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";

import { PrismaClient } from "../src/generated/prisma/client";

config({ path: [".env.local", ".env"], quiet: true });

/** Prisma client for seed scripts: Neon adapter on the DIRECT (unpooled) URL. */
export function createSeedClient() {
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString) throw new Error("DIRECT_URL is not set");
  return new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
}
