// Session builder checks: npm run sessions:check
//
// Calls the real src/server/sessions.ts against the seeded dev branch (run
// `npm run seed:demo` first): live counter = created session, clinical cases
// whole, server refusals. Every session it creates is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { computeFacets, EMPTY_FILTERS, type QuestionFilters } from "@/lib/sessions/filters";
import type { CreateQcmSessionInput } from "@/lib/validations/session";
import { canOpenFacultyYear } from "@/server/access";
import { countSelectedQuestions } from "@/server/session-questions";
import { createQcmSession, getBuilderData, previewQcmSession } from "@/server/sessions";
// `use cache` only works inside Next: load the structure uncached here
import { loadYearCourseExamCounts, loadYearModules } from "@/server/structure";

const DEMO_EMAIL = "demo@tachyqcm.test";
let failures = 0;
const created: string[] = [];

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

function input(yearId: string, filters: Partial<QuestionFilters>, over: Partial<CreateQcmSessionInput> = {}): CreateQcmSessionInput {
  return {
    filters: { yearId, ...EMPTY_FILTERS, ...filters },
    name: "Check – session",
    limit: null,
    timing: "PRACTICE",
    timeLimitMinutes: null,
    shuffle: false,
    ...over,
  };
}

async function create(userId: string, value: CreateQcmSessionInput) {
  const result = await createQcmSession(userId, value);
  if (result.ok) created.push(result.sessionId);
  return result;
}

/** Every clinical case of the session: all its published questions, together and in order. */
async function casesAreWhole(sessionId: string): Promise<boolean> {
  const rows = await prisma.sessionQuestion.findMany({
    where: { sessionId },
    orderBy: { position: "asc" },
    select: { question: { select: { id: true, clinicalCaseId: true, position: true } } },
  });
  const caseIds = [...new Set(rows.map((r) => r.question.clinicalCaseId).filter((id): id is string => id !== null))];
  for (const caseId of caseIds) {
    const expected = await prisma.question.findMany({
      where: { clinicalCaseId: caseId, status: "PUBLISHED", deletedAt: null },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    const start = rows.findIndex((r) => r.question.clinicalCaseId === caseId);
    const slice = rows.slice(start, start + expected.length).map((r) => r.question.id);
    if (slice.join() !== expected.map((q) => q.id).join()) return false;
  }
  return true;
}

async function main() {
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL }, select: { id: true } });
  const fy3a = await prisma.facultyYear.findFirstOrThrow({
    where: { faculty: { slug: "alger" }, studyYear: { slug: "3a" } },
    select: { id: true, studyYear: { select: { slug: true, name: true } } },
  });
  const year3a = { id: fy3a.id, slug: fy3a.studyYear.slug, name: fy3a.studyYear.name, visitFrom: null };
  expect("demo@ can open 3ème année", await canOpenFacultyYear(demo.id, year3a.id));

  console.log("Builder data");
  const data = await getBuilderData(demo.id, year3a, loadYearModules, loadYearCourseExamCounts);
  const published = await prisma.question.count({
    where: { status: "PUBLISHED", deletedAt: null, course: { module: { facultyYearId: year3a.id } } },
  });
  const groupTotal = data.groups.reduce((n, g) => n + g.count, 0);
  expect("groups cover every published question of the year", groupTotal === published, `${groupTotal} vs ${published}`);
  expect("some courses are 'souvent tombé'", data.modules.some((m) => m.courses.some((c) => c.hot)));
  expect("mastery present for demo@ weak courses", data.modules.some((m) => m.courses.some((c) => c.mastery !== null)));
  expect("demo@ has mistakes for the quick start", data.groups.some((g) => g.wrong));
  expect("a Résidanat exam exists in 3A", data.groups.some((g) => g.sourceKind === "RESIDANAT"));

  const cardio = data.modules.find((m) => m.name === "Cardiologie");
  const pneumo = data.modules.find((m) => m.name === "Pneumologie");
  if (!cardio || !pneumo) throw new Error("Demo modules missing: run npm run seed:demo");
  const cardioIds = cardio.courses.map((c) => c.id);
  const allIds = data.modules.flatMap((m) => m.courses.map((c) => c.id));

  console.log("Live counter = created session");
  const combos: [string, Partial<QuestionFilters>][] = [
    ["Cardiologie, everything", { courseIds: cardioIds }],
    ["whole year, Cas clinique only", { courseIds: allIds, types: ["CAS_CLINIQUE"] }],
    ["whole year, QCM + QCS, 2023–2024", { courseIds: allIds, types: ["QCM", "QCS"], yearFrom: 2023, yearTo: 2024 }],
    ["whole year, Résidanat only", { courseIds: allIds, sourceKinds: ["RESIDANAT"] }],
    ["whole year, Mes erreurs", { courseIds: allIds, pool: "MISTAKES" }],
    ["whole year, Jamais vues", { courseIds: allIds, pool: "UNSEEN" }],
  ];
  for (const [label, filters] of combos) {
    const full = { ...EMPTY_FILTERS, ...filters };
    const count = await countSelectedQuestions(demo.id, full);
    const facets = computeFacets(data.groups, full);
    const result = await create(demo.id, input(year3a.id, filters, { name: `Check – ${label}` }));
    if (count.total === 0) {
      expect(`${label}: 0 counted → refused, nothing created`, !result.ok && result.reason === "empty");
      continue;
    }
    const session = result.ok
      ? await prisma.studySession.findUniqueOrThrow({ where: { id: result.sessionId }, select: { questionsCount: true, _count: { select: { questions: true } } } })
      : null;
    expect(
      `${label}: ${count.total} counted = ${session?.questionsCount ?? "–"} created`,
      result.ok && session !== null && session.questionsCount === count.total && session._count.questions === count.total,
    );
    expect(`${label}: instant count (${facets.total}) ≤ exact count`, facets.total <= count.total);
    if (result.ok) expect(`${label}: clinical cases whole and in order`, await casesAreWhole(result.sessionId));
  }

  console.log("Limit, shuffle and exam mode");
  const limited = await create(demo.id, input(year3a.id, { courseIds: allIds }, { limit: 7, shuffle: true, timing: "EXAM", timeLimitMinutes: 15 }));
  if (limited.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({ where: { id: limited.sessionId }, select: { questionsCount: true, timing: true, timeLimitMinutes: true, shuffle: true } });
    expect("limit 7 → at most 7 questions", s.questionsCount > 0 && s.questionsCount <= 7, String(s.questionsCount));
    expect("exam mode and time saved", s.timing === "EXAM" && s.timeLimitMinutes === 15 && s.shuffle);
    expect("limited + shuffled: cases still whole", await casesAreWhole(limited.sessionId));
  } else expect("limited session created", false, limited.reason);

  const residanat = await create(demo.id, input(year3a.id, { courseIds: allIds, sourceKinds: ["RESIDANAT"] }, { name: "Check – kinds" }));
  if (residanat.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({ where: { id: residanat.sessionId }, select: { kindFilters: true } });
    expect("kinds stored on the session", s.kindFilters.join() === "RESIDANAT", s.kindFilters.join());
  } else expect("Résidanat session created", false, residanat.reason);

  console.log("Names");
  const again = await create(demo.id, input(year3a.id, { courseIds: cardioIds }, { name: "Check – Cardiologie, everything" }));
  if (again.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({ where: { id: again.sessionId }, select: { name: true } });
    expect("a taken name gets ' (2)'", s.name === "Check – Cardiologie, everything (2)", s.name);
  }

  console.log("Refusals");
  const empty = await createQcmSession(demo.id, input(year3a.id, { courseIds: cardioIds, yearFrom: 2099, yearTo: 2099 }));
  expect("0 matches → nothing created", !empty.ok && empty.reason === "empty");

  const otherYear = await prisma.course.findFirstOrThrow({ where: { module: { facultyYearId: { not: year3a.id } } }, select: { id: true } });
  const mixed = await previewQcmSession(demo.id, { yearId: year3a.id, ...EMPTY_FILTERS, courseIds: [cardioIds[0], otherYear.id] });
  expect("a course of another year is refused", !mixed.ok && mixed.reason === "courses");

  // Same level, other faculty: Oran's 3A course in Alger's 3A session
  const oranCourse = await prisma.course.findFirst({
    where: { module: { facultyYear: { faculty: { slug: "oran" }, studyYear: { slug: "3a" } } } },
    select: { id: true },
  });
  if (oranCourse) {
    const crossPreview = await previewQcmSession(demo.id, { yearId: year3a.id, ...EMPTY_FILTERS, courseIds: [cardioIds[0], oranCourse.id] });
    expect("a course of Oran's 3A is refused in Alger's 3A (preview)", !crossPreview.ok && crossPreview.reason === "courses");
    const crossCreate = await createQcmSession(demo.id, input(year3a.id, { courseIds: [oranCourse.id] }));
    expect("a course of Oran's 3A is refused in Alger's 3A (create)", !crossCreate.ok && crossCreate.reason === "courses");
  } else expect("Oran 3A has a course (seed)", false);

  const students = await prisma.user.findMany({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  let lockedChecked = false;
  for (const s of students) {
    if (await canOpenFacultyYear(s.id, year3a.id)) continue;
    const locked = await previewQcmSession(s.id, { yearId: year3a.id, ...EMPTY_FILTERS, courseIds: cardioIds });
    expect("a year without subscription is refused", !locked.ok && locked.reason === "year");
    lockedChecked = true;
    break;
  }
  expect("found a student without 3ème année to test the lock", lockedChecked);
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    if (created.length > 0) {
      await prisma.studySession.deleteMany({ where: { id: { in: created } } });
      console.log(`\nCleaned up ${created.length} test sessions.`);
    }
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll session checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
