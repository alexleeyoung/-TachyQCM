// Demo data for development, tests and demos. NEVER run in production.
// Run: npm run seed:demo  (spec: context/features/seed-spec.md)

import bcrypt from "bcryptjs";

import type { PrismaClient } from "../src/generated/prisma/client";
import { createSeedClient } from "./seed-client"; // also loads .env / .env.local
import { SOURCES, STUDY_YEARS, seedReference } from "./seed-data/reference";
import type { YearSlug } from "./seed-data/types";
import { cleanupDemoData } from "./seed-demo/cleanup";
import { buildContent } from "./seed-demo/content";
import { DEMO_PASSWORD, DEMO_SOURCES, type SeedContext } from "./seed-demo/context";
import { buildExtras } from "./seed-demo/extras";
import { assertDemoSeedAllowed } from "./seed-demo/guard";
import { insertAll } from "./seed-demo/insert";
import { buildPeople } from "./seed-demo/people";
import { initRandom } from "./seed-demo/random";
import { buildSessionPlans } from "./seed-demo/session-plans";
import { SessionBuilder, computeCourseStats } from "./seed-demo/sessions";
import { printSummary } from "./seed-demo/summary";

// Runs before anything connects to the database
const host = assertDemoSeedAllowed();

async function loadContext(prisma: PrismaClient): Promise<SeedContext> {
  // Test prices on the dev database (the reference seed never overwrites prices)
  for (const y of STUDY_YEARS) {
    await prisma.studyYear.update({ where: { slug: y.slug }, data: { priceDzd: y.priceDzd } });
  }
  for (const s of DEMO_SOURCES) {
    await prisma.source.upsert({ where: { name: s.name }, update: { kind: s.kind }, create: s });
  }
  const years = await prisma.studyYear.findMany({ select: { id: true, slug: true, priceDzd: true } });
  const sourceNames = [...SOURCES, ...DEMO_SOURCES.map((s) => s.name)];
  const sources = await prisma.source.findMany({ where: { name: { in: sourceNames } }, select: { id: true, name: true } });

  return {
    now: new Date(),
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12), // hashed once, reused for every account
    yearIds: Object.fromEntries(years.map((y) => [y.slug, y.id])) as Record<YearSlug, string>,
    prices: Object.fromEntries(years.map((y) => [y.slug, y.priceDzd])) as Record<YearSlug, number>,
    sourceIds: new Map(sources.map((s) => [s.name, s.id])),
  };
}

async function main(prisma: PrismaClient) {
  console.log(`Demo seed on ${host}\n`);

  console.log("1. Reference data (study years, sources)");
  await seedReference(prisma);
  const ctx = await loadContext(prisma);

  console.log("2. Removing previous demo data");
  const removed = await cleanupDemoData(prisma);
  console.log(`   removed ${removed.users} users, ${removed.modules} modules, ${removed.questions} questions (and their data)`);

  console.log("3. Building demo data in memory");
  initRandom();
  const people = buildPeople(ctx);
  const content = buildContent(ctx, people.ids);
  const sessionBuilder = new SessionBuilder(ctx, content);
  buildSessionPlans(content, people, ctx).forEach((plan) => sessionBuilder.add(plan));
  const sessions = sessionBuilder.rows;
  const stats = computeCourseStats(content, sessions);
  const extras = buildExtras(content, people, ctx);

  console.log("4. Writing to the database");
  await insertAll(prisma, { people, content, sessions, stats, extras });

  await printSummary(prisma, people);
  console.log("\n✔ Demo seed complete.");
}

const prisma = createSeedClient();
main(prisma)
  .catch((e) => {
    console.error("\n✘ Demo seed failed:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
