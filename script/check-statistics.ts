// Statistics page checks: npm run statistics:check
//
// Calls the real service against the seeded dev branch (dev branch only). Two temporary students:
// course counters in two Alger 3A modules and one Oran course, a few sessions. Everything made
// here belongs to the temporary accounts and goes with them (cascade) at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { FEW_ANSWERS } from "@/lib/statistics";
import { getDashboardStats } from "@/server/dashboard";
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
  } finally {
    // Counters and sessions go with the accounts (Cascade)
    await prisma.user.deleteMany({ where: { email: { startsWith: `${PREFIX}-` } } });
  }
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
