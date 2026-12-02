import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// Prisma 7 does not load env files by itself
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // The CLI (migrate, seed, studio) uses the DIRECT (unpooled) Neon connection
    url: env("DIRECT_URL"),
  },
});
