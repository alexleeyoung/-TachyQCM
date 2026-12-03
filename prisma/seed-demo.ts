// Demo data for development, tests and demos. NEVER run in production.
// Run: npm run seed:demo  (spec: context/features/seed-spec.md)

import bcrypt from "bcryptjs";
import { addDays } from "date-fns";

import type { PrismaClient } from "../src/generated/prisma/client";
import { createSeedClient } from "./seed-client"; // also loads .env / .env.local
import { seedReference } from "./seed-data/reference";
import type { YearSlug } from "./seed-data/types";
import { cleanupDemoData } from "./seed-demo/cleanup";
import { buildContent } from "./seed-demo/content";
import { ALGER_PRICES, DEMO_FACULTIES, DEMO_PASSWORD, ORAN_PROMO_DAYS, ORAN_YEARS, type SeedContext } from "./seed-demo/context";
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

/** Faculties and their years with test prices (dev only: overwritten on every run). */
async function loadContext(prisma: PrismaClient): Promise<SeedContext> {
  const now = new Date();
  const faculties = {} as SeedContext["facultyIds"];
  for (const f of DEMO_FACULTIES) {
    const row = await prisma.faculty.upsert({ where: { slug: f.slug }, update: { ...f }, create: { ...f }, select: { id: true } });
    faculties[f.slug] = row.id;
  }
  const levels = await prisma.studyYear.findMany({ select: { id: true, slug: true } });
  const levelId = Object.fromEntries(levels.map((l) => [l.slug, l.id])) as Record<YearSlug, string>;

  const upsertYear = async (facultyId: string, slug: YearSlug, data: { priceDzd: number; promoPriceDzd: number | null; promoEndsAt: Date | null }) => {
    const key = { facultyId_studyYearId: { facultyId, studyYearId: levelId[slug] } };
    const row = await prisma.facultyYear.upsert({
      where: key,
      update: { ...data, isActive: true },
      create: { facultyId, studyYearId: levelId[slug], ...data, isActive: true },
      select: { id: true },
    });
    return row.id;
  };

  const algerYears: Partial<Record<YearSlug, string>> = {};
  for (const [slug, price] of Object.entries(ALGER_PRICES) as [YearSlug, number][]) {
    algerYears[slug] = await upsertYear(faculties.alger, slug, { priceDzd: price, promoPriceDzd: null, promoEndsAt: null });
  }
  const oranYears: Partial<Record<YearSlug, string>> = {};
  const oranPrices: Partial<Record<YearSlug, number>> = {};
  for (const y of ORAN_YEARS) {
    oranYears[y.slug] = await upsertYear(faculties.oran, y.slug, { priceDzd: y.price, promoPriceDzd: y.promo, promoEndsAt: addDays(now, ORAN_PROMO_DAYS) });
    oranPrices[y.slug] = y.promo;
  }

  return {
    now,
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12), // hashed once, reused for every account
    facultyIds: faculties,
    facultyYearIds: { alger: algerYears, oran: oranYears },
    prices: { alger: ALGER_PRICES, oran: oranPrices },
  };
}

async function main(prisma: PrismaClient) {
  console.log(`Demo seed on ${host}\n`);

  console.log("1. Reference data (study levels), demo faculties and their years");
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
  buildSessionPlans(content, people).forEach((plan) => sessionBuilder.add(plan));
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
