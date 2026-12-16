// "Anciennes sessions" checks: npm run session-history:check
//
// Calls the real service against the seeded dev branch (dev branch only). A temporary student
// subscribed to Alger 3A gets ~46 QCM sessions (single-module, mixed, exam mode, answered or not,
// one without course rows), plus one in Oran 3A, one in an Alger year they don't have (locked)
// and one exam session; another temporary student gets one session. Everything is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { comboKey, HISTORY_PAGE_SIZE } from "@/lib/sessions/history";
import type { Params } from "@/lib/sessions/url";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { getQcmHistory } from "@/server/session-history";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-history";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempUser(name: string) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date() },
    select: { id: true },
  });
}

interface SessionSpec {
  userId: string;
  facultyYearId: string;
  name: string;
  courseIds: string[];
  minutesAgo: number;
  mode?: "BY_QCM" | "BY_EXAM";
  timing?: "PRACTICE" | "EXAM";
  /** Questions in the session; the first `answered` are answered, `correct` of them right. */
  questionIds?: string[];
  answered?: number;
  correct?: number;
  completed?: boolean;
}

async function session(spec: SessionSpec): Promise<string> {
  const at = new Date(Date.now() - spec.minutesAgo * 60_000);
  const questionIds = spec.questionIds ?? [];
  const answered = spec.answered ?? 0;
  const correct = spec.correct ?? 0;
  const s = await prisma.studySession.create({
    data: {
      userId: spec.userId,
      facultyYearId: spec.facultyYearId,
      name: spec.name,
      mode: spec.mode ?? "BY_QCM",
      timing: spec.timing ?? "PRACTICE",
      timeLimitMinutes: spec.timing === "EXAM" ? 30 : null,
      // Unfinished sessions claim more questions than answered, so they never read as "done"
      questionsCount: spec.completed ? questionIds.length : questionIds.length + 10,
      correctCount: correct,
      completedAt: spec.completed ? at : null,
      createdAt: at,
      updatedAt: at,
      courses: { create: spec.courseIds.map((courseId) => ({ courseId })) },
      questions: {
        create: questionIds.map((questionId, i) => ({
          questionId,
          position: i + 1,
          ...(i < answered ? { answeredAt: at, selectedOptions: ["A"], isCorrect: i < correct } : {}),
        })),
      },
    },
    select: { id: true },
  });
  return s.id;
}

const ids = (page: { sessions: { id: string }[] }) => page.sessions.map((s) => s.id);

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const otherYear = await prisma.facultyYear.findFirstOrThrow({
    where: { facultyId: alger.id, studyYear: { slug: { notIn: ["3a", "residanat"] } }, modules: { some: { courses: { some: {} } } } },
    select: { id: true, modules: { select: { courses: { select: { id: true }, take: 1 } }, take: 1 } },
  });
  const oranCourse = await prisma.course.findFirst({ where: { module: { facultyYear: { faculty: { slug: "oran" } } } }, select: { id: true, module: { select: { facultyYearId: true } } } });
  const modules = await prisma.module.findMany({
    where: { facultyYearId: year.id, courses: { some: { questions: { some: { status: "PUBLISHED", deletedAt: null } } } } },
    orderBy: { sortOrder: "asc" },
    take: 3,
    select: {
      id: true,
      name: true,
      courses: {
        where: { questions: { some: { status: "PUBLISHED", deletedAt: null } } },
        take: 1,
        select: { id: true, name: true, questions: { where: { status: "PUBLISHED", deletedAt: null }, take: 4, select: { id: true } } },
      },
    },
  });
  if (modules.length < 3) throw new Error("Seed: three Alger 3A modules with published questions needed");
  const [A, B, C] = modules.map((m) => ({ id: m.id, name: m.name, course: m.courses[0] }));

  const student = await tempUser("student");
  const other = await tempUser("other");
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId: student.id, facultyYearId: year.id, source: "ADMIN_GRANT", startsAt: new Date(now - 86_400_000), expiresAt: new Date(now + 300 * 86_400_000) },
  });

  // 30 single-module A sessions, the first 10 started (2/4 answered, 1 right = 50 %)
  let minutes = 10;
  for (let i = 0; i < 30; i++) {
    await session({
      userId: student.id,
      facultyYearId: year.id,
      name: `${PREFIX} révision ${i}`,
      courseIds: [A.course.id],
      minutesAgo: minutes++,
      questionIds: A.course.questions.map((q) => q.id),
      answered: i < 10 ? 2 : 0,
      correct: i < 10 ? 1 : 0,
    });
  }
  const mixedAB: string[] = [];
  for (let i = 0; i < 8; i++) {
    mixedAB.push(await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} mixte ${i}`, courseIds: [B.course.id, A.course.id], minutesAgo: minutes++ }));
  }
  const mixedABC = await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} trois modules`, courseIds: [A.course.id, B.course.id, C.course.id], minutesAgo: minutes++ });
  const examB = await session({
    userId: student.id,
    facultyYearId: year.id,
    name: `${PREFIX} examen blanc`,
    courseIds: [B.course.id],
    timing: "EXAM",
    minutesAgo: minutes++,
    questionIds: B.course.questions.map((q) => q.id),
    answered: 1,
    correct: 1,
  });
  const perfect = await session({
    userId: student.id,
    facultyYearId: year.id,
    name: `${PREFIX} Hépatite parfaite`,
    courseIds: [C.course.id],
    minutesAgo: minutes++,
    questionIds: C.course.questions.map((q) => q.id),
    answered: C.course.questions.length,
    correct: C.course.questions.length,
    completed: true,
  });
  const low = await session({
    userId: student.id,
    facultyYearId: year.id,
    name: `${PREFIX} ratée`,
    courseIds: [C.course.id],
    minutesAgo: minutes++,
    questionIds: C.course.questions.map((q) => q.id),
    answered: 2,
    correct: 0,
  });
  const noCourses = await session({
    userId: student.id,
    facultyYearId: year.id,
    name: `${PREFIX} sans cours`,
    courseIds: [],
    minutesAgo: minutes++,
    questionIds: B.course.questions.map((q) => q.id),
  });
  const locked = await session({ userId: student.id, facultyYearId: otherYear.id, name: `${PREFIX} ancienne année`, courseIds: [otherYear.modules[0].courses[0].id], minutesAgo: minutes++ });
  const examMode = await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} par examen`, courseIds: [A.course.id], mode: "BY_EXAM", minutesAgo: 1 });
  const oran = oranCourse
    ? await session({ userId: student.id, facultyYearId: oranCourse.module.facultyYearId, name: `${PREFIX} oran`, courseIds: [oranCourse.id], minutesAgo: 2 })
    : null;
  const others = await session({ userId: other.id, facultyYearId: year.id, name: `${PREFIX} autre`, courseIds: [A.course.id], minutesAgo: 3 });
  const expectedAll = 30 + 8 + 1 + 1 + 1 + 1 + 1 + 1; // + locked

  const accessible = await getAccessibleFacultyYearIds(student.id, alger.id);
  const history = (params: Params = {}) => getQcmHistory(student.id, alger.id, year.id, accessible, params);

  console.log("Scope and pages");
  const first = await history();
  expect("every QCM session of the year + the locked one", first.page.totalAll === expectedAll, `${first.page.totalAll} vs ${expectedAll}`);
  expect(`page 1 holds ${HISTORY_PAGE_SIZE}`, first.page.sessions.length === HISTORY_PAGE_SIZE);
  expect("page count", first.page.pageCount === Math.ceil(expectedAll / HISTORY_PAGE_SIZE));
  const all = [...ids(first.page), ...ids((await history({ page: "2" })).page), ...ids((await history({ page: "3" })).page)];
  expect("pages cover every session once", new Set(all).size === expectedAll && all.length === expectedAll);
  expect("newest first", first.page.sessions[0].name === `${PREFIX} révision 0`, first.page.sessions[0].name);
  const past = await history({ page: "99" });
  expect("page past the end = last page", past.page.page === first.page.pageCount && past.page.sessions.length > 0);
  expect("exam session not listed", !all.includes(examMode));
  if (oran) expect("Oran session not listed in Alger", !all.includes(oran));
  expect("another student's session not listed", !all.includes(others));
  expect("locked session listed as locked", (await history({ status: "locked" })).page.sessions.map((s) => s.id).join() === locked);
  const otherView = await getQcmHistory(other.id, alger.id, year.id, await getAccessibleFacultyYearIds(other.id, alger.id), {});
  expect("other student sees only their own", otherView.page.totalAll === 1);

  console.log("Search");
  const accent = await history({ q: "hepatite" });
  expect("name, accent-insensitive", ids(accent.page).join() === perfect, ids(accent.page).join());
  const byModule = await history({ q: B.name.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "") });
  expect("module name", [examB, mixedABC, ...mixedAB].every((id) => ids(byModule.page).includes(id)), String(byModule.page.total));
  const byCourse = await history({ q: C.course.name.toUpperCase() });
  expect("course name", [perfect, low, mixedABC].every((id) => ids(byCourse.page).includes(id)), String(byCourse.page.total));

  console.log("Modules and mixed sessions");
  const anyB = await history({ modules: B.id });
  expect("at least one module", anyB.page.total === 8 + 1 + 1 + 1, String(anyB.page.total)); // mixed AB, ABC, exam B, no-courses (B)
  const allAB = await history({ modules: `${A.id},${B.id}`, match: "all" });
  expect("every chosen module", allAB.page.total === 9, String(allAB.page.total));
  const mixed = await history({ mix: "mixed" });
  expect("mixed sessions", mixed.page.total === 9, String(mixed.page.total));
  const combo = await history({ combo: comboKey([A.id, B.id]) });
  expect("exact combination", combo.page.total === 8 && ids(combo.page).every((id) => mixedAB.includes(id)), String(combo.page.total));
  const combos = first.page.facets.combos;
  expect("combinations listed with counts", combos.find((c) => c.key === comboKey([A.id, B.id]))?.count === 8 && combos.some((c) => c.key === comboKey([A.id, B.id, C.id])));
  expect("module facet = direct count", first.page.facets.byModule[A.id] === 30 + 8 + 1, String(first.page.facets.byModule[A.id]));
  const fallback = (await history({ q: `${PREFIX} sans cours` })).page.sessions[0];
  expect("session without course rows takes its questions' modules", fallback?.id === noCourses && fallback.modules.map((m) => m.id).join() === B.id);
  expect("unknown module in the URL dropped", (await history({ modules: "nope" })).state.moduleIds.length === 0);

  console.log("Status, sort");
  const started = await history({ status: "started" });
  expect("started sessions", started.page.total === 10 + 1 + 1, String(started.page.total)); // 10 révisions, exam B, ratée
  expect("status facet = filtered total", first.page.facets.byStatus.started === started.page.total);
  expect("old mode filter in the URL ignored", (await history({ timing: "EXAM" })).page.total === first.page.total);
  const examCard = started.page.sessions.find((s) => s.id === examB);
  expect("unfinished exam: no score", examCard !== undefined && examCard.timing === "EXAM" && examCard.score === null);
  const byScore = await history({ sort: "score" });
  expect("lowest score first", byScore.page.sessions[0].id === low, byScore.page.sessions[0].name);
  expect("finished session at 100 %", (await history({ status: "done" })).page.sessions.find((s) => s.id === perfect)?.score === 100);
  expect("type counts on the cards", first.page.sessions[0].typeCounts && Object.values(first.page.sessions[0].typeCounts).reduce((a, b) => a + (b ?? 0), 0) > 0);
  const none = await history({ status: "locked", mix: "mixed" });
  expect("no match gives relax suggestions", none.page.total === 0 && none.relax.length > 0);
}

async function cleanup() {
  // Users cascade to their subscriptions, sessions, course rows and answers
  await prisma.user.deleteMany({ where: { email: { startsWith: `${PREFIX}-` } } });
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(async () => {
    await cleanup().catch((error) => console.error("cleanup failed", error));
    const left = await prisma.user.count({ where: { email: { startsWith: `${PREFIX}-` } } });
    console.log(left === 0 ? "Cleaned up." : `⚠ ${left} temporary users left`);
    console.log(failures === 0 ? "All session history checks passed." : `${failures} check(s) failed.`);
    await prisma.$disconnect();
    process.exit(failures === 0 ? 0 : 1);
  });
