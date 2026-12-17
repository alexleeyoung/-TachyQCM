// Statistics page checks: npm run statistics:check
//
// Calls the real service against the seeded dev branch (dev branch only). Two temporary students:
// course counters in two Alger 3A modules and one Oran course, a few sessions. Everything made
// here belongs to the temporary accounts and goes with them (cascade) at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { FEW_ANSWERS } from "@/lib/statistics";
import { getDashboardStats } from "@/server/dashboard";
import { countSelectedQuestions } from "@/server/session-questions";
import { getStatistics } from "@/server/statistics";
import { loadYearModules } from "@/server/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-statistics";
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

async function yearOf(faculty: string, level: string) {
  return prisma.facultyYear.findFirstOrThrow({ where: { faculty: { slug: faculty }, studyYear: { slug: level } }, select: { id: true } });
}

function session(userId: string, facultyYearId: string, name: string, state: "todo" | "started" | "done") {
  const now = new Date();
  return prisma.studySession.create({
    data: {
      userId,
      facultyYearId,
      name: `${PREFIX} ${name}`,
      mode: "BY_QCM",
      questionsCount: 0,
      startedAt: state === "todo" ? null : now,
      completedAt: state === "done" ? now : null,
    },
  });
}

async function main() {
  const alger3a = await yearOf("alger", "3a");
  const oran = await prisma.facultyYear.findFirst({ where: { faculty: { slug: "oran" } }, select: { id: true } });
  const modules = (await loadYearModules(alger3a.id)).filter((m) => m.courses.length >= 2);
  if (modules.length < 2) throw new Error("Seed: two Alger 3A modules with two courses needed");
  const [m1, m2] = modules;
  const [c1, c2] = m1.courses;
  const [c3] = m2.courses;

  const student = await tempUser("student");
  const other = await tempUser("other");
  try {
    await prisma.userCourseStat.createMany({
      data: [
        { userId: student.id, courseId: c1.id, answeredCount: 20, correctCount: 8 },
        { userId: student.id, courseId: c2.id, answeredCount: 12, correctCount: 11 },
        { userId: student.id, courseId: c3.id, answeredCount: 4, correctCount: 1 },
        { userId: other.id, courseId: c1.id, answeredCount: 50, correctCount: 50 },
      ],
    });
    if (oran) {
      const oranCourse = await prisma.course.findFirst({ where: { module: { facultyYearId: oran.id } }, select: { id: true } });
      if (oranCourse) await prisma.userCourseStat.create({ data: { userId: student.id, courseId: oranCourse.id, answeredCount: 40, correctCount: 40 } });
    }
    await session(student.id, alger3a.id, "terminée", "done");
    await session(student.id, alger3a.id, "en cours", "started");
    await session(student.id, alger3a.id, "pas commencée", "todo");
    await session(other.id, alger3a.id, "autre", "done");

    console.log("Résumé");
    const { summary, modules: stats } = await getStatistics(student.id, alger3a.id, loadYearModules);
    const dashboard = await getDashboardStats(student.id, alger3a.id);
    expect("answers = the dashboard's", summary.answered === dashboard.answeredCount && summary.answered === 36, String(summary.answered));
    expect("rate = the dashboard's", summary.rate === dashboard.successRate && summary.rate === 56, String(summary.rate));
    expect("justes counted", summary.correct === 20, String(summary.correct));
    expect("finished sessions = the dashboard's", summary.completedSessions === dashboard.completedSessions && summary.completedSessions === 1);
    expect("one session in progress (not started one left out)", summary.inProgressSessions === 1, String(summary.inProgressSessions));
    expect("streak = the dashboard's", summary.streakDays === dashboard.streakDays);

    console.log("Par module");
    const s1 = stats.modules.find((m) => m.id === m1.id);
    const s2 = stats.modules.find((m) => m.id === m2.id);
    expect("module total = sum of its counters", s1?.answered === 32 && s1.correct === 19, `${s1?.answered}/${s1?.correct}`);
    expect("module with only few answers flagged and last", s2?.fewAnswers === true && stats.modules.at(-1)?.id === m2.id);
    expect("courses weakest first", s1?.courses[0].id === c1.id && s1.courses[1].id === c2.id);
    expect("course under 10 answers greyed", s2?.courses.find((c) => c.id === c3.id)?.fewAnswers === true);
    expect("other modules of the year listed as untouched", stats.untouched.every((u) => u.id !== m1.id && u.id !== m2.id) && stats.modules.length === 2);
    expect("priority: courses with ≥ 10 answers, weakest first", stats.priority.map((c) => c.id).join() === [c1.id, c2.id].join() && stats.priority.every((c) => c.answered >= FEW_ANSWERS));
    expect("another student's and Oran's counters left out", stats.answered === 36);

    if (oran) {
      console.log("Oran");
      const oranStats = await getStatistics(student.id, oran.id, loadYearModules);
      expect("Oran page shows only Oran", oranStats.summary.answered <= 40 && oranStats.modules.modules.every((m) => m.id !== m1.id && m.id !== m2.id));
      expect("Alger sessions not counted in Oran", oranStats.summary.completedSessions === 0 && oranStats.summary.inProgressSessions === 0);
    }

    console.log("Empty");
    const empty = await getStatistics((await tempUser("empty")).id, alger3a.id, loadYearModules);
    expect("no answer → empty summary", empty.summary.answered === 0 && empty.summary.rate === null && empty.modules.modules.length === 0);
    expect("no answer → nothing seen, year total counted", empty.summary.coverage.seen === 0 && empty.summary.coverage.total > 0);

    await checkCoverage(student.id, other.id, alger3a.id, oran?.id ?? null, [c1.id, c2.id, c3.id]);
  } finally {
    // Counters, sessions and answers go with the accounts (Cascade); then the temporary questions
    await prisma.user.deleteMany({ where: { email: { startsWith: `${PREFIX}-` } } });
    await prisma.option.deleteMany({ where: { question: { statement: { startsWith: PREFIX } } } });
    await prisma.question.deleteMany({ where: { statement: { startsWith: PREFIX } } });
  }
}

/** Published standalone questions of a course (so the builder's case completion can't change the counts). */
function standalone(courseId: string, take: number) {
  return prisma.question.findMany({
    where: { courseId, status: "PUBLISHED", deletedAt: null, clinicalCaseId: null },
    orderBy: { id: "asc" },
    take,
    select: { id: true, examId: true },
  });
}

async function answer(sessionId: string, answers: { questionId: string; correct: boolean; at: Date }[]) {
  await prisma.sessionQuestion.createMany({
    data: answers.map((a, i) => ({
      sessionId,
      questionId: a.questionId,
      position: i,
      selectedOptions: [],
      isCorrect: a.correct,
      answeredAt: a.at,
    })),
  });
}

/** Seen / wrong worked out in JavaScript from the student's answers (latest answer per question). */
async function directCoverage(userId: string, courseId: string) {
  const rows = await prisma.sessionQuestion.findMany({
    where: { session: { userId }, answeredAt: { not: null }, question: { courseId, status: "PUBLISHED", deletedAt: null } },
    select: { questionId: true, isCorrect: true, answeredAt: true },
  });
  const latest = new Map<string, { at: number; correct: boolean | null }>();
  for (const r of rows) {
    const at = r.answeredAt!.getTime();
    if ((latest.get(r.questionId)?.at ?? -1) < at) latest.set(r.questionId, { at, correct: r.isCorrect });
  }
  const total = await prisma.question.count({ where: { courseId, status: "PUBLISHED", deletedAt: null } });
  return { seen: latest.size, wrong: [...latest.values()].filter((l) => l.correct === false).length, total };
}

function countCaseQuestions(courseId: string) {
  return prisma.question.count({ where: { courseId, status: "PUBLISHED", deletedAt: null, clinicalCaseId: { not: null } } });
}

async function checkCoverage(userId: string, otherId: string, yearId: string, oranYearId: string | null, courseIds: string[]) {
  console.log("Couverture et Mes erreurs");
  const [q1, q2, q3] = await standalone(courseIds[0], 3);
  const [q4] = await standalone(courseIds[1], 1);
  const [q5] = await standalone(courseIds[2], 1);
  if (!q1 || !q2 || !q3 || !q4 || !q5) throw new Error("Seed: standalone published questions needed in the three courses");

  const day = 86_400_000;
  const t = Date.now();
  const older = await session(userId, yearId, "couverture ancienne", "done");
  const newer = await session(userId, yearId, "couverture récente", "started");
  // q1 wrong; q2 wrong then right; q3 right then wrong; q4 right; q5 wrong
  await answer(older.id, [
    { questionId: q1.id, correct: false, at: new Date(t - 3 * day) },
    { questionId: q2.id, correct: false, at: new Date(t - 3 * day) },
    { questionId: q3.id, correct: true, at: new Date(t - 3 * day) },
  ]);
  await answer(newer.id, [
    { questionId: q2.id, correct: true, at: new Date(t - day) },
    { questionId: q3.id, correct: false, at: new Date(t - day) },
    { questionId: q4.id, correct: true, at: new Date(t - day) },
    { questionId: q5.id, correct: false, at: new Date(t - day) },
  ]);
  // Another student's wrong answer on q4 never counts
  const otherSession = await session(otherId, yearId, "couverture autre", "done");
  await answer(otherSession.id, [{ questionId: q4.id, correct: false, at: new Date(t) }]);

  // A draft and a soft-deleted question of course 1, both answered wrong: never counted
  const hidden = await Promise.all(
    (["DRAFT", "DELETED"] as const).map((kind, i) =>
      prisma.question.create({
        data: {
          examId: q1.examId,
          courseId: courseIds[0],
          questionType: "QCS",
          position: 9000 + i,
          statement: `${PREFIX} ${kind}`,
          status: kind === "DRAFT" ? "DRAFT" : "PUBLISHED",
          deletedAt: kind === "DELETED" ? new Date() : null,
        },
        select: { id: true },
      }),
    ),
  );
  await answer(newer.id, hidden.map((h) => ({ questionId: h.id, correct: false, at: new Date(t) })));

  // An Oran question answered: absent from Alger's coverage
  if (oranYearId) {
    const oranQ = await prisma.question.findFirst({
      where: { status: "PUBLISHED", deletedAt: null, course: { module: { facultyYearId: oranYearId } } },
      select: { id: true },
    });
    if (oranQ) {
      const oranSession = await session(userId, oranYearId, "couverture oran", "done");
      await answer(oranSession.id, [{ questionId: oranQ.id, correct: false, at: new Date(t) }]);
    }
  }

  const { summary, modules } = await getStatistics(userId, yearId, loadYearModules);
  const courses = new Map(modules.modules.flatMap((m) => m.courses).map((c) => [c.id, c]));
  const expected = [
    { seen: 3, wrong: 2 },
    { seen: 1, wrong: 0 },
    { seen: 1, wrong: 1 },
  ];

  for (const [i, courseId] of courseIds.entries()) {
    const shown = courses.get(courseId);
    const direct = await directCoverage(userId, courseId);
    const label = `course ${i + 1}`;
    expect(`${label}: seen / wrong as answered`, shown?.seen === expected[i].seen && shown?.wrong === expected[i].wrong, `${shown?.seen}/${shown?.wrong}`);
    expect(
      `${label}: seen, total, wrong = direct counts`,
      shown?.seen === direct.seen && shown?.total === direct.total && shown?.wrong === direct.wrong,
      `${JSON.stringify(shown && { seen: shown.seen, total: shown.total, wrong: shown.wrong })} vs ${JSON.stringify(direct)}`,
    );
    // The builder completes clinical cases: with cases in the course, compare on standalone
    // questions only (every answer of this fixture is on a standalone question).
    const caseQuestions = await countCaseQuestions(courseId);
    const filters = { ...EMPTY_FILTERS, courseIds: [courseId], types: caseQuestions > 0 ? (["QCM", "QCS", "QROC"] as const).slice() : [] };
    const unseen = await countSelectedQuestions(userId, { ...filters, pool: "UNSEEN" });
    const mistakes = await countSelectedQuestions(userId, { ...filters, pool: "MISTAKES" });
    const unseenHere = shown ? shown.total - caseQuestions - shown.seen : -1;
    const scope = caseQuestions > 0 ? " (standalone)" : "";
    expect(`${label}: total − seen = builder's "Jamais vues"${scope}`, unseenHere === unseen.total, `${unseenHere} vs ${unseen.total}`);
    expect(`${label}: wrong = builder's "Mes erreurs"${scope}`, shown?.wrong === mistakes.total, `${shown?.wrong} vs ${mistakes.total}`);
  }

  const c1 = courses.get(courseIds[0]);
  expect("wrong then right is not à revoir; right then wrong is", c1?.wrong === 2);
  expect("draft and soft-deleted questions not counted", c1?.seen === 3);
  expect("year summary = the module sums (Oran and the other student left out)", summary.coverage.seen === 5 && summary.coverage.wrong === 3, `${summary.coverage.seen}/${summary.coverage.wrong}`);
  const yearTotal = await prisma.question.count({ where: { status: "PUBLISHED", deletedAt: null, course: { module: { facultyYearId: yearId } } } });
  expect("year total = published questions of the year", summary.coverage.total === yearTotal, `${summary.coverage.total} vs ${yearTotal}`);
  const untouchedTotal = modules.untouched.reduce((n, m) => n + m.total, 0);
  const touchedTotal = modules.modules.reduce((n, m) => n + m.total, 0);
  expect("untouched modules carry their totals", untouchedTotal + touchedTotal === yearTotal && modules.untouched.every((m) => m.total >= 0));
}

main()
  .then(async () => {
    const left = await prisma.user.count({ where: { email: { startsWith: `${PREFIX}-` } } });
    if (left > 0) {
      failures++;
      console.error(`  ✘ ${left} temporary account(s) left`);
    }
    console.log(failures === 0 ? "\nAll statistics checks passed" : `\n${failures} check(s) failed`);
    process.exitCode = failures === 0 ? 0 : 1;
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
