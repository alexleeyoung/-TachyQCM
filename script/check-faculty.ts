// Faculty spaces checks: npm run faculty:check
//
// Against the seeded dev branch (refused anywhere else, like the demo seed):
// - no row is left without a faculty year,
// - access follows decision F3 for the demo accounts of Alger and Oran,
// - a faculty's code grants only that faculty's year.
// The code check creates a temporary account and code, both deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { formatCode } from "@/lib/subscriptions/codes";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { redeemCode } from "@/server/codes";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const TEMP_EMAIL = "check-faculty@tachyqcm.test";
const TEMP_CODE = formatCode("ORA", "CHKF4C2Y");
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function checkNoOrphans() {
  console.log("Every row has a faculty year");
  const tables = ["modules", "subscriptions", "approval_codes", "payments", "payment_proofs", "study_sessions"];
  for (const table of tables) {
    const [{ n }] = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT COUNT(*)::int AS n FROM ${table} t LEFT JOIN faculty_years fy ON fy.id = t.faculty_year_id WHERE fy.id IS NULL`,
    );
    expect(`${table}: none without a faculty year`, n === 0, String(n));
  }
}

type Years = Record<string, Record<string, string>>;

async function loadYears(): Promise<{ faculties: Record<string, string>; years: Years }> {
  const rows = await prisma.facultyYear.findMany({
    where: { faculty: { slug: { in: ["alger", "oran"] } } },
    select: { id: true, faculty: { select: { id: true, slug: true } }, studyYear: { select: { slug: true } } },
  });
  const faculties: Record<string, string> = {};
  const years: Years = {};
  for (const r of rows) {
    faculties[r.faculty.slug] = r.faculty.id;
    (years[r.faculty.slug] ??= {})[r.studyYear.slug] = r.id;
  }
  if (!faculties.alger || !faculties.oran) throw new Error("Alger or Oran missing: run npm run seed:demo");
  return { faculties, years };
}

async function accessOf(email: string, facultyId: string, years: Record<string, string>): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const ids = await getAccessibleFacultyYearIds(user.id, facultyId);
  const slugOf = new Map(Object.entries(years).map(([slug, id]) => [id, slug]));
  return ids.map((id) => slugOf.get(id) ?? `?${id}`).sort().join(",");
}

async function checkAccess(faculties: Record<string, string>, years: Years) {
  console.log("Access (F3)");
  const allAlger = Object.keys(years.alger).sort().join(",");
  const allOran = Object.keys(years.oran).sort().join(",");
  const cases: [string, string, string, string][] = [
    ["oran@ in Oran: its 3A", "oran@tachyqcm.test", "oran", "3a"],
    ["oran@ in Alger: nothing", "oran@tachyqcm.test", "alger", ""],
    ["multi@ in Alger: 3A only", "multi@tachyqcm.test", "alger", "3a"],
    ["multi@ in Oran: Résidanat opens every Oran year", "multi@tachyqcm.test", "oran", allOran],
    ["residanat@ in Alger: every Alger year", "residanat@tachyqcm.test", "alger", allAlger],
    ["residanat@ in Oran: nothing", "residanat@tachyqcm.test", "oran", ""],
    ["suboran@ (sub admin) in Oran: every year", "suboran@tachyqcm.test", "oran", allOran],
    ["suboran@ (sub admin) in Alger: nothing", "suboran@tachyqcm.test", "alger", ""],
    ["admin@ in Oran: every year", "admin@tachyqcm.test", "oran", allOran],
  ];
  for (const [label, email, faculty, expected] of cases) {
    const got = await accessOf(email, faculties[faculty], years[faculty]);
    expect(label, got === expected, `got "${got}"`);
  }
}

async function checkCode(faculties: Record<string, string>, years: Years) {
  console.log("An Oran code grants Oran's year only");
  const user = await prisma.user.create({ data: { email: TEMP_EMAIL, emailVerified: new Date() }, select: { id: true } });
  await prisma.approvalCode.create({
    data: { code: TEMP_CODE, facultyYearId: years.oran["3a"], validUntil: new Date(Date.now() + 86_400_000) },
  });
  const result = await redeemCode(user.id, TEMP_CODE);
  expect("code redeemed", result.ok, JSON.stringify(result));
  const subs = await prisma.subscription.findMany({ where: { userId: user.id }, select: { facultyYearId: true } });
  expect("one subscription, on Oran's 3A", subs.length === 1 && subs[0].facultyYearId === years.oran["3a"]);
  expect("opens Oran's 3A", (await getAccessibleFacultyYearIds(user.id, faculties.oran)).includes(years.oran["3a"]));
  expect("opens nothing in Alger", (await getAccessibleFacultyYearIds(user.id, faculties.alger)).length === 0);
}

async function cleanup() {
  const user = await prisma.user.findUnique({ where: { email: TEMP_EMAIL }, select: { id: true } });
  if (user) await prisma.subscription.deleteMany({ where: { userId: user.id } });
  await prisma.approvalCode.deleteMany({ where: { code: TEMP_CODE } });
  await prisma.user.deleteMany({ where: { email: TEMP_EMAIL } });
}

async function main() {
  await cleanup(); // leftovers of a crashed run
  try {
    await checkNoOrphans();
    const { faculties, years } = await loadYears();
    await checkAccess(faculties, years);
    await checkCode(faculties, years);
  } finally {
    await cleanup();
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll faculty checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
