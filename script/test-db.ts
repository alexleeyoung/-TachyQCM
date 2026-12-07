// Database smoke test: npx tsx script/test-db.ts
//
// Checks the connection, the migrations, the seed data and the hand-written
// constraints, then writes a full content chain inside a transaction that is
// always rolled back, so the database is left unchanged.

import { config } from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";

import { PrismaClient } from "../src/generated/prisma/client";

config({ path: [".env.local", ".env"], quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

// Same setup as src/lib/prisma.ts (which can't be imported here: it is server-only)
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });

const EXPECTED_CHECKS = [
  "faculties_code_check",
  "faculty_years_promo_check",
  "options_label_check",
  "study_sessions_year_range_check",
  "subscriptions_dates_check",
  "subscriptions_source_check",
];

class Rollback extends Error {}

let failures = 0;

async function check(name: string, fn: () => Promise<string | void>) {
  try {
    const detail = await fn();
    console.log(`✔ ${name}${detail ? ` (${detail})` : ""}`);
  } catch (e) {
    failures++;
    console.error(`✘ ${name}\n  ${e instanceof Error ? e.message : String(e)}`);
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function expectRejected(constraint: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    assert(String(e).includes(constraint), `failed, but not on ${constraint}: ${String(e)}`);
    return;
  }
  throw new Error(`${constraint} did not reject the insert`);
}

async function testConnection() {
  const [row] = await prisma.$queryRaw<{ version: string }[]>`SELECT version()`;
  assert(row, "no result from SELECT version()");
  assert(new URL(connectionString!).host.includes("-pooler"), "DATABASE_URL is not the pooled URL");
  return row.version.split(" ").slice(0, 2).join(" ") + ", pooled";
}

async function testMigrations() {
  const rows = await prisma.$queryRaw<{ name: string; finished: boolean }[]>`
    SELECT migration_name AS name, finished_at IS NOT NULL AS finished
    FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  assert(rows.length > 0, "no migrations applied");
  assert(rows.every((r) => r.finished), "a migration did not finish");
  return `${rows.length} applied`;
}

async function testSeedData() {
  const [years, alger, residanat] = await Promise.all([
    prisma.studyYear.count(),
    prisma.faculty.findUnique({ where: { slug: "alger" }, select: { _count: { select: { years: true } } } }),
    prisma.studyYear.findUnique({ where: { slug: "residanat" }, select: { unlocksAllYears: true } }),
  ]);
  assert(years === 7, `expected 7 study years, found ${years}`);
  assert(alger !== null, "no Alger faculty");
  assert(residanat?.unlocksAllYears, "Résidanat should unlock all years");
  return `${years} study years, Alger with ${alger?._count.years} years`;
}

async function testSchemaExtras() {
  const checks = await prisma.$queryRaw<{ name: string }[]>`
    SELECT conname::text AS name FROM pg_constraint WHERE contype = 'c'`;
  const names = checks.map((c) => c.name);
  const missing = EXPECTED_CHECKS.filter((c) => !names.includes(c));
  assert(missing.length === 0, `missing constraints: ${missing.join(", ")}`);

  const ext = await prisma.$queryRaw<unknown[]>`SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'`;
  assert(ext.length === 1, "pg_trgm extension missing");

  const idx = await prisma.$queryRaw<unknown[]>`
    SELECT 1 FROM pg_indexes WHERE indexname = 'questions_statement_trgm_idx'`;
  assert(idx.length === 1, "trigram index missing");
  return `${EXPECTED_CHECKS.length} checks, pg_trgm, trigram index`;
}

// Writes test data and always rolls it back
async function inRollback(fn: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<void>) {
  try {
    await prisma.$transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

async function testWriteAndCascade() {
  await inRollback(async (tx) => {
    const year = await tx.facultyYear.findFirstOrThrow({ where: { faculty: { slug: "alger" }, studyYear: { slug: "3a" } }, select: { id: true } });
    const user = await tx.user.create({
      data: { email: `test-db-${Date.now()}@example.test`, accounts: { create: { type: "oidc", provider: "test", providerAccountId: `t-${Date.now()}` } } },
    });
    const mod = await tx.module.create({ data: { facultyYearId: year.id, name: `Test module ${Date.now()}` } });
    const course = await tx.course.create({ data: { moduleId: mod.id, name: "Test course" } });
    const exam = await tx.exam.create({
      data: { moduleId: mod.id, kind: "EXTERNAT", examYear: 2024, period: "P1" },
    });
    const question = await tx.question.create({
      data: {
        examId: exam.id,
        courseId: course.id,
        questionType: "QCS",
        position: 1,
        statement: "Test question",
        status: "PUBLISHED",
        options: { create: [{ label: "A", text: "Yes", isCorrect: true }, { label: "B", text: "No" }] },
      },
      select: { options: { select: { label: true }, orderBy: { label: "asc" } } },
    });
    assert(question.options.map((o) => o.label).join() === "A,B", "options not saved");

    await tx.user.delete({ where: { id: user.id } });
    const accounts = await tx.account.count({ where: { userId: user.id } });
    assert(accounts === 0, "user accounts were not cascade-deleted");
  });
  return "user → account cascade, module → course → exam → question → options, rolled back";
}

// Each rejected insert aborts its transaction, so each runs in its own one
async function testConstraintsReject() {
  await expectRejected("options_label_check", () =>
    inRollback(async (tx) => {
      await tx.$executeRaw`INSERT INTO options (id, question_id, label, text) VALUES ('t', 't', 'F', 't')`;
    }),
  );
  await expectRejected("study_sessions_year_range_check", () =>
    inRollback(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO study_sessions (id, user_id, faculty_year_id, name, mode, questions_count, exam_year_from, exam_year_to, updated_at)
        VALUES ('t', 't', 't', 't', 'BY_QCM', 1, 2024, 2015, now())`;
    }),
  );
  await expectRejected("subscriptions_source_check", () =>
    inRollback(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO subscriptions (id, user_id, faculty_year_id, source, expires_at)
        VALUES ('t', 't', 't', 'CODE', now() + interval '1 year')`;
    }),
  );
  await expectRejected("faculties_code_check", () =>
    inRollback(async (tx) => {
      await tx.$executeRaw`INSERT INTO faculties (id, slug, name, full_name, code, color) VALUES ('t', 't', 't', 't', 'al', 'red')`;
    }),
  );
  await expectRejected("faculty_years_promo_check", () =>
    inRollback(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO faculty_years (id, faculty_id, study_year_id, price_dzd, promo_price_dzd)
        VALUES ('t', 't', 't', 3000, 2000)`;
    }),
  );
  return "bad label, bad year range, CODE without code, bad faculty code, promo without end all rejected";
}

async function main() {
  await check("Connection", testConnection);
  await check("Migrations", testMigrations);
  await check("Seed data", testSeedData);
  await check("Constraints and indexes exist", testSchemaExtras);
  await check("Write, read and cascade delete", testWriteAndCascade);
  await check("Constraints reject bad data", testConstraintsReject);

  console.log(failures === 0 ? "\nAll database checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().finally(() => prisma.$disconnect());
