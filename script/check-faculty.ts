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
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { redeemCode } from "@/server/codes";
import { getContinueSessions, getShellData } from "@/server/dashboard";
import { createExamSession, createQcmSession, getExamProgress, previewQcmSession } from "@/server/sessions";
// `use cache` (getYearModules) only works inside Next: load the structure uncached here
import { loadYearModules } from "@/server/structure";
import { getOtherFacultySubscriptions, getSubscriptionPageData } from "@/server/subscriptions";
import { getVisitableFaculties } from "@/server/visits";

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
  console.log("Access (F3 + visits of the same level)");
  const allAlger = Object.keys(years.alger).sort().join(",");
  const allOran = Object.keys(years.oran).sort().join(",");
  const cases: [string, string, string, string][] = [
    ["oran@ in Oran: its 3A", "oran@tachyqcm.test", "oran", "3a"],
    ["oran@ in Alger: 3A by visit", "oran@tachyqcm.test", "alger", "3a"],
    ["multi@ in Alger: 3A + Résidanat by visit (no 6-year bonus)", "multi@tachyqcm.test", "alger", "3a,residanat"],
    ["multi@ in Oran: Résidanat opens every Oran year", "multi@tachyqcm.test", "oran", allOran],
    ["residanat@ in Alger: every Alger year", "residanat@tachyqcm.test", "alger", allAlger],
    ["residanat@ in Oran: Résidanat by visit only", "residanat@tachyqcm.test", "oran", "residanat"],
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
  // S1: typed on Alger's page, the success names the code's own faculty
  expect("the result names Oran", result.ok && result.facultySlug === "oran" && result.facultyName === "Oran", JSON.stringify(result));
  const subs = await prisma.subscription.findMany({ where: { userId: user.id }, select: { facultyYearId: true } });
  expect("one subscription, on Oran's 3A", subs.length === 1 && subs[0].facultyYearId === years.oran["3a"]);
  expect("opens Oran's 3A", (await getAccessibleFacultyYearIds(user.id, faculties.oran)).includes(years.oran["3a"]));
  const inAlger = await getAccessibleFacultyYearIds(user.id, faculties.alger);
  expect("opens only Alger's 3A by visit", inAlger.length === 1 && inAlger[0] === years.alger["3a"]);
}

/** oran@ (subscribed to Oran 3A only) in Alger: Alger's 3A by visit, nothing else (cross-faculty part 1). */
async function checkOranOnlySeesNoAlger(faculties: Record<string, string>, years: Years) {
  console.log("oran@ sees only the same level (3A) in Alger");
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "oran@tachyqcm.test" }, select: { id: true } });
  const alger = faculties.alger;
  const accessible = await getAccessibleFacultyYearIds(user.id, alger);
  expect("accessible in Alger: its 3A only", accessible.length === 1 && accessible[0] === years.alger["3a"]);
  const shell = await getShellData(user.id, alger, loadYearModules);
  if (!shell) throw new Error("shell data null for an existing account");
  expect(
    "shell: Alger 3A by visit, only a visit subscription (via Oran)",
    shell.years.length === 1 &&
      shell.years[0].id === years.alger["3a"] &&
      shell.years[0].visitFrom === "Oran" &&
      shell.subscriptions.every((x) => x.via === "visit" && x.fromFacultySlug === "oran"),
    JSON.stringify(shell.subscriptions),
  );
  const sessions = await getContinueSessions(user.id, alger, null, accessible);
  const algerYearIds = new Set(Object.values(years.alger));
  const sessionYears = await prisma.studySession.findMany({ where: { id: { in: sessions.map((x) => x.id) } }, select: { facultyYearId: true } });
  expect("dashboard sessions: none outside Alger (and none of Oran)", sessionYears.every((x) => algerYearIds.has(x.facultyYearId)));

  const visits = await getVisitableFaculties(user.id);
  const page = await getSubscriptionPageData(user.id, alger, new Date(), visits);
  expect("subscription page: no Alger subscription", page.subscriptions.length === 0);
  expect("subscription page: offers are Alger's years", page.years.every((y) => algerYearIds.has(y.id)));
  expect(
    "subscription page: Alger 3A « Inclus » via Oran, nothing else",
    page.years.every((y) => (y.id === years.alger["3a"] ? y.includedBy?.facultySlug === "oran" : y.includedBy === null)),
  );
  const others = await getOtherFacultySubscriptions(user.id, alger);
  // Other visible faculties with an open 3A (added by hand on the dev branch) show as visits
  expect(
    "\"Tes autres facultés\": Oran (home), any other only as a visit",
    others[0]?.slug === "oran" && !others[0].visiting && others.slice(1).every((o) => o.visiting),
    JSON.stringify(others.map((o) => [o.slug, o.visiting])),
  );

  // Another level of Alger stays closed
  const otherLevel = Object.entries(years.alger).find(([slug]) => slug !== "3a" && slug !== "residanat")?.[1];
  const course = otherLevel ? await prisma.course.findFirst({ where: { module: { facultyYearId: otherLevel } }, select: { id: true } }) : null;
  const exam = otherLevel ? await prisma.exam.findFirst({ where: { module: { facultyYearId: otherLevel } }, select: { id: true } }) : null;
  if (course && otherLevel) {
    const preview = await previewQcmSession(user.id, { yearId: otherLevel, ...EMPTY_FILTERS, courseIds: [course.id] });
    expect("QCM counter on another Alger level: refused", !preview.ok && preview.reason === "year");
    const created = await createQcmSession(user.id, {
      filters: { yearId: otherLevel, ...EMPTY_FILTERS, courseIds: [course.id] },
      name: "",
      limit: null,
      timing: "PRACTICE",
      timeLimitMinutes: null,
      shuffle: false,
    });
    expect("QCM session on another Alger level: refused", !created.ok && created.reason === "year");
  } else expect("Alger has another level with a course (seed)", false);
  if (exam && otherLevel) {
    const created = await createExamSession(user.id, { yearId: otherLevel, examIds: [exam.id], name: "", timing: "PRACTICE", timeLimitMinutes: null });
    expect("exam session on another Alger level: refused", !created.ok && created.reason === "year");
  }
  const course3a = await prisma.course.findFirst({ where: { module: { facultyYearId: years.alger["3a"] } }, select: { id: true } });
  if (course3a) {
    const preview = await previewQcmSession(user.id, { yearId: years.alger["3a"], ...EMPTY_FILTERS, courseIds: [course3a.id] });
    expect("QCM counter on Alger's 3A (visit): allowed", preview.ok);
  }
  // Same level in Oran: its own catalog progress never includes Alger's exams
  const progress = await getExamProgress(user.id, years.oran["3a"]);
  const algerExams = new Set((await prisma.exam.findMany({ where: { module: { facultyYearId: { in: [...algerYearIds] } } }, select: { id: true } })).map((e) => e.id));
  expect("Oran 3A progress: no Alger exam", progress.every((p) => !algerExams.has(p.examId)));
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
    await checkOranOnlySeesNoAlger(faculties, years);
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
