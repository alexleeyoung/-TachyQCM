// Dashboard checks: npm run dashboard:check
//
// Calls the real src/server/dashboard.ts queries against the seeded dev branch
// (run `npm run seed:demo` first) and checks the expected dashboard per demo account.
// The npm script runs tsx with `--conditions=react-server`: that is how `server-only`
// (and React's `cache`) resolve outside Next, exactly as in a Server Component.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { countTypes, getDominantType } from "@/lib/question-types";
import { algiersDay, computeStreak, computeStreakFromDays } from "@/lib/streak";
import { resolveYear } from "@/lib/years";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { getContinueSessions, getDashboardStats, getNewExamsSince, getShellData, getWeakestCourses } from "@/server/dashboard";
// `use cache` (getYearModules) only works inside Next: load the structure uncached here
import { loadYearModules } from "@/server/structure";

let failures = 0;

// Not from @/server/faculties: it imports next/navigation (notFound), which only loads inside Next
function loadFacultyBySlug(slug: string) {
  return prisma.faculty.findUnique({ where: { slug }, select: { id: true, slug: true } });
}

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

// ------------------------------------------------------------
// Pure functions
// ------------------------------------------------------------

function checkPureFunctions() {
  console.log("computeStreak / getDominantType");
  const at = (iso: string) => new Date(iso);
  const today = at("2026-12-02T10:00:00Z");
  expect("no answers → 0", computeStreak([], today) === 0);
  expect("today only → 1", computeStreak([at("2026-12-02T08:00:00Z")], today) === 1);
  expect("yesterday + today → 2", computeStreak([at("2026-12-01T09:00:00Z"), at("2026-12-02T08:00:00Z")], today) === 2);
  expect("yesterday without today still counts → 1", computeStreak([at("2026-12-01T09:00:00Z")], today) === 1);
  expect("a gap breaks the streak → 1", computeStreak([at("2026-11-29T09:00:00Z"), at("2026-12-02T08:00:00Z")], today) === 1);
  // 23:30 UTC on Dec 1 is 00:30 on Dec 2 in Algiers (UTC+1)
  expect("23:30 UTC counts as the next day in Algiers", computeStreak([at("2026-12-01T23:30:00Z")], at("2026-12-02T12:00:00Z")) === 1
    && computeStreak([at("2026-12-01T23:30:00Z")], at("2026-12-03T12:00:00Z")) === 1);

  expect("clear winner", getDominantType({ QCM: 2, QCS: 5 }) === "QCS");
  expect("tie: CAS_CLINIQUE first", getDominantType({ QCM: 3, CAS_CLINIQUE: 3 }) === "CAS_CLINIQUE");
  expect("tie: QCM before QCS", getDominantType({ QCS: 2, QCM: 2 }) === "QCM");
  expect("tie: QCS before QROC", getDominantType({ QROC: 1, QCS: 1 }) === "QCS");
  expect("empty → null", getDominantType({}) === null);

  const counts = countTypes([
    { questionType: "QCM", inClinicalCase: false, count: 3 },
    { questionType: "QCM", inClinicalCase: true, count: 2 },
    { questionType: "QCS", inClinicalCase: true, count: 1 },
  ]);
  expect("countTypes: clinical-case questions count as CAS_CLINIQUE", counts.QCM === 3 && counts.CAS_CLINIQUE === 3 && counts.QCS === undefined);
  const dates = [at("2026-11-30T09:00:00Z"), at("2026-12-01T23:30:00Z"), at("2026-12-02T08:00:00Z")];
  expect("computeStreakFromDays matches computeStreak", computeStreakFromDays(dates.map(algiersDay), today) === computeStreak(dates, today));
}

// ------------------------------------------------------------
// Demo accounts
// ------------------------------------------------------------

async function load(email: string, slug?: string, facultySlug = "alger") {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`${email} not found: run npm run seed:demo`);
  const faculty = await loadFacultyBySlug(facultySlug);
  if (!faculty) throw new Error(`Faculty ${facultySlug} not found: run npm run seed:demo`);
  const [shell, accessible] = await Promise.all([
    getShellData(user.id, faculty.id, loadYearModules),
    getAccessibleFacultyYearIds(user.id, faculty.id),
  ]);
  if (!shell) throw new Error(`${email}: shell data null for an existing account`);
  const year = resolveYear(shell.years, slug) ?? null;
  const sessions = await getContinueSessions(user.id, faculty.id, year?.id ?? null, accessible);
  const stats = year ? await getDashboardStats(user.id, year.id) : null;
  const weakest = year ? await getWeakestCourses(user.id, year.id) : null;
  return { shell, year, sessions, stats, weakest };
}

const slugs = (d: Awaited<ReturnType<typeof load>>) => d.shell.years.map((y) => y.slug).join(",");
const session = (d: Awaited<ReturnType<typeof load>>, name: string) => d.sessions.find((s) => s.name === name);

async function checkDemo() {
  console.log("demo@");
  const d3 = await load("demo@tachyqcm.test");
  expect("years = 3a,5a, 3a by default", slugs(d3) === "3a,5a" && d3.year?.slug === "3a", slugs(d3));
  const cardio = session(d3, "Cardio – révision P2");
  expect("\"Cardio – révision P2\" about half answered", !!cardio && cardio.answeredCount > 0 && cardio.answeredCount < cardio.questionsCount);
  const cas = session(d3, "Cas cliniques cardio");
  expect("\"Cas cliniques cardio\": 0 answered, CAS_CLINIQUE border", !!cas && cas.answeredCount === 0 && getDominantType(cas.typeCounts) === "CAS_CLINIQUE");
  const weak = (d3.weakest ?? []).filter((c) => c.successRate < 50).map((c) => c.courseName);
  expect("weakest < 50 %: HTA, Insuffisance cardiaque, Asthme", ["HTA", "Insuffisance cardiaque", "Asthme"].every((n) => weak.includes(n)), weak.join(", "));
  expect("streak ≥ 1", (d3.stats?.streakDays ?? 0) >= 1, String(d3.stats?.streakDays));
  expect("no locked session", d3.sessions.every((s) => !s.isLocked));

  const d5 = await load("demo@tachyqcm.test", "5a");
  expect("5a: \"Gynéco – P1 + rattrapage\"", !!session(d5, "Gynéco – P1 + rattrapage"));
  const bad = await load("demo@tachyqcm.test", "1a");
  expect("inaccessible ?year=1a falls back to 3a", bad.year?.slug === "3a");
}

async function checkOthers() {
  console.log("expiring@ / expired@ / residanat@ / free@ / devices@");
  const expiring = await load("expiring@tachyqcm.test");
  const sub = expiring.shell.subscriptions.find((s) => s.facultyYearId === expiring.year?.id);
  expect("expiring@: 3a only, expires in 9–10 days", slugs(expiring) === "3a" && !!sub && sub.daysLeft >= 9 && sub.daysLeft <= 10, `${sub?.daysLeft}`);

  const expired = await load("expired@tachyqcm.test");
  expect("expired@: no accessible year", expired.year === null);
  expect("expired@: \"Pédiatrie – révision\" locked", session(expired, "Pédiatrie – révision")?.isLocked === true);

  const residanat = await load("residanat@tachyqcm.test", "1a");
  expect("residanat@: 7 years", residanat.shell.years.length === 7, slugs(residanat));
  expect("residanat@: 1a stats include the completed session", (residanat.stats?.answeredCount ?? 0) > 0 && (residanat.stats?.completedSessions ?? 0) >= 1);

  const free = await load("free@tachyqcm.test");
  expect("free@: no accessible year", free.year === null);
  expect("free@: \"Cardio – examen gratuit\" locked", session(free, "Cardio – examen gratuit")?.isLocked === true);

  const devices = await load("devices@tachyqcm.test");
  expect("devices@: 1a only, no session, no weak course", slugs(devices) === "1a" && devices.sessions.length === 0 && devices.weakest?.length === 0);
}

async function checkFaculties() {
  console.log("oran@ / multi@ (faculty spaces)");
  const oranInAlger = await load("oran@tachyqcm.test");
  expect("oran@ in Alger: no accessible year", oranInAlger.year === null);
  const oran = await load("oran@tachyqcm.test", undefined, "oran");
  expect("oran@ in Oran: 3a only", slugs(oran) === "3a", slugs(oran));
  const multiAlger = await load("multi@tachyqcm.test");
  expect("multi@ in Alger: 3a only (Oran's Résidanat opens nothing here)", slugs(multiAlger) === "3a", slugs(multiAlger));
  const multiOran = await load("multi@tachyqcm.test", undefined, "oran");
  expect("multi@ in Oran: Résidanat opens Oran's 2 years", slugs(multiOran) === "3a,residanat", slugs(multiOran));
}

/** Faculty year ids of one faculty. */
async function yearIdsOf(facultySlug: string): Promise<Set<string>> {
  const rows = await prisma.facultyYear.findMany({ where: { faculty: { slug: facultySlug } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

async function checkIsolation() {
  console.log("Nothing from another faculty (Alger's dashboard)");
  const alger = await yearIdsOf("alger");
  for (const email of ["demo@tachyqcm.test", "multi@tachyqcm.test", "oran@tachyqcm.test", "expired@tachyqcm.test"]) {
    const d = await load(email);
    const sessionYears = await prisma.studySession.findMany({
      where: { id: { in: d.sessions.map((x) => x.id) } },
      select: { facultyYearId: true },
    });
    const ok =
      sessionYears.every((x) => alger.has(x.facultyYearId)) &&
      d.shell.subscriptions.every((x) => alger.has(x.facultyYearId)) &&
      d.shell.modules.every((m) => alger.has(m.facultyYearId)) &&
      d.shell.years.every((y) => alger.has(y.id));
    expect(`${email}: sessions, subscriptions, modules and years are Alger's`, ok);
  }

  // The one-query session list gives the same answered counts as counting the rows
  const demo = await load("demo@tachyqcm.test");
  const answered = await prisma.sessionQuestion.groupBy({
    by: ["sessionId"],
    where: { sessionId: { in: demo.sessions.map((x) => x.id) }, answeredAt: { not: null } },
    _count: { _all: true },
  });
  const byId = new Map(answered.map((a) => [a.sessionId, a._count._all]));
  expect("getContinueSessions: answered counts match the rows", demo.sessions.every((x) => x.answeredCount === (byId.get(x.id) ?? 0)));
}

/** "Nouveau à Alger": the visit row of demo@ is moved back, then restored. */
async function checkNewExamsBanner() {
  console.log("\"Nouveau à Alger\" banner");
  const faculty = await loadFacultyBySlug("alger");
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: "demo@tachyqcm.test" }, select: { id: true } });
  const oran = await prisma.user.findUniqueOrThrow({ where: { email: "oran@tachyqcm.test" }, select: { id: true } });
  const accessible = await getAccessibleFacultyYearIds(demo.id, faculty!.id);
  const exam = await prisma.exam.findFirst({
    where: { publishedAt: { not: null }, module: { facultyYearId: { in: accessible } } },
    orderBy: { publishedAt: "desc" },
    select: { publishedAt: true },
  });
  if (!exam?.publishedAt) {
    console.log("  – skipped: no published exam with publishedAt in demo@'s Alger years");
    return;
  }
  const key = { userId_facultyId: { userId: demo.id, facultyId: faculty!.id } };
  const before = await prisma.facultyVisit.findUnique({ where: key, select: { lastSeenAt: true } });
  try {
    await prisma.facultyVisit.deleteMany({ where: { userId: demo.id, facultyId: faculty!.id } });
    expect("first visit: no banner", (await getNewExamsSince(demo.id, faculty!.id, accessible)).banner === null);

    const lastSeenAt = new Date(exam.publishedAt.getTime() - 1000);
    await prisma.facultyVisit.create({ data: { userId: demo.id, facultyId: faculty!.id, lastSeenAt } });
    const { banner } = await getNewExamsSince(demo.id, faculty!.id, accessible);
    expect("exam published since the visit: banner with labels", !!banner && banner.count >= 1 && banner.labels.length >= 1, JSON.stringify(banner));

    const oranAccess = await getAccessibleFacultyYearIds(oran.id, faculty!.id);
    expect("oran@ in Alger: no banner (no Alger year)", (await getNewExamsSince(oran.id, faculty!.id, oranAccess)).banner === null);
  } finally {
    await prisma.facultyVisit.deleteMany({ where: { userId: demo.id, facultyId: faculty!.id } });
    if (before) await prisma.facultyVisit.create({ data: { userId: demo.id, facultyId: faculty!.id, lastSeenAt: before.lastSeenAt } });
  }
}

async function main() {
  checkPureFunctions();
  await checkDemo();
  await checkOthers();
  await checkFaculties();
  await checkIsolation();
  await checkNewExamsBanner();
  console.log(failures === 0 ? "\nAll dashboard checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
