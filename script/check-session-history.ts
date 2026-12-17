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
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { renameSessionSchema } from "@/lib/validations/session-history";
import type { Params } from "@/lib/sessions/url";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { deleteSession, getQcmHistory, getSessionStats, renameSession, restartSession } from "@/server/session-history";
import { countSelectedQuestions } from "@/server/session-questions";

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
  shuffle?: boolean;
  /** Answers given this many minutes ago (default: the session's own time). */
  answeredMinutesAgo?: number;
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
      shuffle: spec.shuffle ?? false,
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
          ...(i < answered
            ? {
                answeredAt: spec.answeredMinutesAgo === undefined ? at : new Date(Date.now() - spec.answeredMinutesAgo * 60_000),
                selectedOptions: ["A"],
                isCorrect: i < correct,
              }
            : {}),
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

  await statsChecks({ student, other, year, locked, examB, examMode, A, C });
  await cardActions({ student, other, alger, year, locked, others, A, C, history });
}

type StatsCtx = {
  student: { id: string };
  other: { id: string };
  year: { id: string };
  locked: string;
  examB: string;
  examMode: string;
  A: { course: { id: string; questions: { id: string }[] } };
  C: { course: { id: string; questions: { id: string }[] } };
};

async function statsOf(userId: string, sessionId: string, facultySlug = "alger") {
  return getSessionStats(userId, facultySlug, sessionId);
}

/** Part 3: the statistics page equals direct counts, hides what must stay hidden, follows the chain. */
async function statsChecks({ student, other, year, locked, examB, examMode, A, C }: StatsCtx) {
  console.log("Statistics");
  const questionIds = [...A.course.questions, ...C.course.questions].map((q) => q.id);
  const answers = questionIds.map((_, i) => ({
    answered: i < questionIds.length - 1, // the last one stays unanswered
    correct: i % 2 === 0,
    flagged: i % 3 === 0,
    confidence: i === 0 ? ("SURE" as const) : i === 1 ? ("SURE" as const) : null,
    time: 30 + i,
  }));
  const created = await prisma.studySession.create({
    data: {
      userId: student.id,
      facultyYearId: year.id,
      name: `${PREFIX} stats`,
      mode: "BY_QCM",
      questionsCount: questionIds.length,
      correctCount: answers.filter((a) => a.answered && a.correct).length,
      courses: { create: [{ courseId: A.course.id }, { courseId: C.course.id }] },
      questions: {
        create: questionIds.map((questionId, i) => ({
          questionId,
          position: i + 1,
          isFlagged: answers[i].flagged,
          ...(answers[i].answered
            ? { answeredAt: new Date(), selectedOptions: ["A"], isCorrect: answers[i].correct, timeSpentSec: answers[i].time, confidence: answers[i].confidence }
            : {}),
        })),
      },
    },
    select: { id: true },
  });
  const load = await statsOf(student.id, created.id);
  if (load.status !== "ok") return expect("stats of an own session", false, load.status);
  const { stats } = load;
  const rows = await prisma.sessionQuestion.findMany({ where: { sessionId: created.id }, select: { answeredAt: true, isCorrect: true, isFlagged: true, timeSpentSec: true, questionId: true } });
  const answered = rows.filter((r) => r.answeredAt);
  expect(
    "totals = direct counts",
    stats.totals.total === rows.length &&
      stats.totals.answered === answered.length &&
      stats.totals.correct === answered.filter((r) => r.isCorrect).length &&
      stats.totals.wrong === answered.filter((r) => r.isCorrect === false).length &&
      stats.totals.flagged === rows.filter((r) => r.isFlagged).length &&
      stats.totals.timeSec === answered.reduce((n, r) => n + (r.timeSpentSec ?? 0), 0),
    JSON.stringify(stats.totals),
  );
  const sum = (items: { total: number; correct: number }[]) => [items.reduce((n, i) => n + i.total, 0), items.reduce((n, i) => n + i.correct, 0)].join();
  expect("courses and types add up", sum(stats.breakdowns.courses) === `${stats.totals.total},${stats.totals.correct}` && sum(stats.breakdowns.types) === sum(stats.breakdowns.courses));
  expect("mixed session: per module breakdown", stats.breakdowns.modules.length === 2);
  expect("weakest course first", stats.breakdowns.courses.every((c, i, all) => i === 0 || (all[i - 1].score ?? 101) <= (c.score ?? 101)));
  expect("sure but wrong counted", stats.confidence?.sureButWrong === 1, JSON.stringify(stats.confidence));
  const correctOptions = await prisma.option.findMany({ where: { questionId: { in: questionIds }, isCorrect: true }, select: { questionId: true, label: true } });
  const byPosition = new Map(rows.map((r) => [r.questionId, r]));
  const reviewOk = stats.review.every((row, i) => {
    const qid = questionIds[i];
    const expected = correctOptions.filter((o) => o.questionId === qid).map((o) => o.label).sort().join();
    return byPosition.get(qid)?.answeredAt ? row.correctLabels?.join() === expected : row.correctLabels === null;
  });
  expect("review: correct labels for answered rows only (practice)", reviewOk && stats.review.length === questionIds.length);

  const exam = await statsOf(student.id, examB);
  if (exam.status !== "ok") return expect("stats of the unfinished exam", false);
  expect("unfinished exam: score hidden", !exam.stats.scoreVisible && exam.stats.totals.correct === 0 && exam.stats.session.score === null && exam.stats.confidence === null);
  expect("unfinished exam: no correct label anywhere", exam.stats.review.every((r) => r.correctLabels === null && r.result !== "correct" && r.result !== "wrong"));
  const examRestart = await restartSession(student.id, (await alger()).id, examB, "wrong");
  expect("unfinished exam: 'refaire mes erreurs' has nothing", !examRestart.ok && examRestart.reason === "empty");

  expect("another student's id: not found", (await statsOf(other.id, created.id)).status === "not-found");
  const examStats = await statsOf(student.id, examMode);
  expect("an exam session: moved to the exam page", examStats.status === "moved" && examStats.mode === "exam");
  const moved = await statsOf(student.id, created.id, "oran");
  expect("another faculty's URL: moved to its own", moved.status === "moved" && moved.facultySlug === "alger");
  const lockedStats = await statsOf(student.id, locked);
  expect("locked session readable", lockedStats.status === "ok" && lockedStats.stats.session.status === "locked");

  console.log("Subset restarts and attempts");
  const facultyId = (await alger()).id;
  const wrong = await restartSession(student.id, facultyId, created.id, "wrong");
  const wrongIds = rows.filter((r) => r.answeredAt && r.isCorrect === false).map((r) => r.questionId);
  if (!wrong.ok) return expect("wrong-only restart", false, wrong.reason);
  const wrongSession = await sessionIdsOf(wrong.sessionId);
  // A wrong question in a clinical case brings its whole case; standalone ones come alone
  expect("wrong-only restart keeps the wrong questions", wrongIds.every((id) => wrongSession.includes(id)), `${wrongSession.length} vs ${wrongIds.length}`);
  expect("wrong-only restart named after its variant", (await nameOf(wrong.sessionId)) === `${PREFIX} stats · erreurs`);
  const flagged = await restartSession(student.id, facultyId, created.id, "flagged");
  const flaggedIds = rows.filter((r) => r.isFlagged).map((r) => r.questionId);
  const flaggedSession = flagged.ok ? await sessionIdsOf(flagged.sessionId) : [];
  expect("flagged-only restart keeps the flagged questions", flagged.ok && flaggedIds.every((id) => flaggedSession.includes(id)));

  // Answer the wrong-only attempt right, then restart it again: a chain of 3
  await prisma.sessionQuestion.updateMany({ where: { sessionId: wrong.sessionId }, data: { answeredAt: new Date(), isCorrect: true, selectedOptions: ["A"] } });
  const third = await restartSession(student.id, facultyId, wrong.sessionId);
  if (!third.ok) return expect("third attempt", false);
  const second = await statsOf(student.id, wrong.sessionId);
  expect(
    "progress against the previous attempt, on shared questions",
    second.status === "ok" && second.stats.progress?.after === 100 && second.stats.progress.shared > 0 && second.stats.progress.before < 100,
    second.status === "ok" ? JSON.stringify(second.stats.progress) : second.status,
  );
  const thirdStats = await statsOf(student.id, third.sessionId);
  expect(
    "attempt chain after two restarts (both directions, siblings included)",
    thirdStats.status === "ok" &&
      thirdStats.stats.attempts.length === 4 && // first, wrong-only, flagged-only, third
      thirdStats.stats.attempts.filter((a) => a.current).length === 1 &&
      thirdStats.stats.session.attempt === 3,
    thirdStats.status === "ok" ? JSON.stringify(thirdStats.stats.attempts.map((a) => a.name)) : thirdStats.status,
  );
  const firstStats = await statsOf(student.id, created.id);
  expect("the first attempt sees the whole chain too", firstStats.status === "ok" && firstStats.stats.attempts.length === 4 && firstStats.stats.progress === null);
}

const alger = () => prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });

type Ctx = {
  student: { id: string };
  other: { id: string };
  alger: { id: string };
  year: { id: string };
  locked: string;
  others: string;
  A: { course: { id: string; questions: { id: string }[] } };
  C: { course: { id: string; questions: { id: string }[] } };
  history: (params?: Params) => ReturnType<typeof getQcmHistory>;
};

const nameOf = async (id: string) => (await prisma.studySession.findUnique({ where: { id }, select: { name: true } }))?.name;
const sessionIdsOf = async (id: string) =>
  (await prisma.sessionQuestion.findMany({ where: { sessionId: id }, orderBy: { position: "asc" }, select: { questionId: true } })).map((q) => q.questionId);

async function cardActions({ student, other, alger, year, locked, others, A, C, history }: Ctx) {
  console.log("Rename");
  const r0 = await prisma.studySession.findFirstOrThrow({ where: { userId: student.id, name: `${PREFIX} révision 0` }, select: { id: true } });
  const r1 = await prisma.studySession.findFirstOrThrow({ where: { userId: student.id, name: `${PREFIX} révision 1` }, select: { id: true } });
  const dup = await renameSession(student.id, alger.id, r1.id, `${PREFIX} révision 0`, `${PREFIX} révision 1`);
  expect("a name taken by another session is deduped", dup.ok && dup.name === `${PREFIX} révision 0 (2)`, JSON.stringify(dup));
  const stale = await renameSession(student.id, alger.id, r1.id, "Autre", `${PREFIX} révision 1`);
  expect("stale expected name refused", !stale.ok && stale.reason === "stale" && (await nameOf(r1.id)) === `${PREFIX} révision 0 (2)`);
  const same = await renameSession(student.id, alger.id, r1.id, `${PREFIX} révision 0 (2)`, `${PREFIX} révision 0 (2)`);
  expect("renaming to its own name keeps it (no self dedupe)", same.ok && same.name === `${PREFIX} révision 0 (2)`);
  expect("empty name refused by the schema", !renameSessionSchema.safeParse({ facultySlug: "alger", sessionId: r1.id, name: "  ", expectedName: "x" }).success);
  const lockedName = (await nameOf(locked))!;
  const renamedLocked = await renameSession(student.id, alger.id, locked, `${PREFIX} ancienne renommée`, lockedName);
  expect("a locked session can be renamed", renamedLocked.ok && (await nameOf(locked)) === `${PREFIX} ancienne renommée`);
  const othersRename = await renameSession(student.id, alger.id, others, "Piratée", `${PREFIX} autre`);
  expect("another student's session: not found", !othersRename.ok && othersRename.reason === "not-found" && (await nameOf(others)) === `${PREFIX} autre`);
  const oran = await prisma.faculty.findUnique({ where: { slug: "oran" }, select: { id: true } });
  if (oran) {
    const wrongFaculty = await renameSession(student.id, oran.id, r1.id, "X", `${PREFIX} révision 0 (2)`);
    expect("own session through another faculty: not found", !wrongFaculty.ok && wrongFaculty.reason === "not-found");
  }

  console.log("Restart");
  const restarted = await restartSession(student.id, alger.id, r0.id);
  expect("restart creates a new session", restarted.ok);
  if (!restarted.ok) return;
  const retry = await prisma.studySession.findUniqueOrThrow({
    where: { id: restarted.sessionId },
    select: { name: true, retryOfId: true, mode: true, timing: true, questionsCount: true, correctCount: true, courses: { select: { courseId: true } } },
  });
  expect("same questions, same order", (await sessionIdsOf(restarted.sessionId)).join() === (await sessionIdsOf(r0.id)).join());
  expect("no answer copied", (await prisma.sessionQuestion.count({ where: { sessionId: restarted.sessionId, answeredAt: { not: null } } })) === 0 && retry.correctCount === 0);
  expect("name deduped, retry_of_id set", retry.name === `${PREFIX} révision 0 (3)` && retry.retryOfId === r0.id, retry.name);
  expect("courses and mode copied", retry.courses.map((c) => c.courseId).join() === A.course.id && retry.mode === "BY_QCM" && retry.timing === "PRACTICE");
  expect("old session unchanged", (await prisma.sessionQuestion.count({ where: { sessionId: r0.id, answeredAt: { not: null } } })) === 2);
  const second = await restartSession(student.id, alger.id, restarted.sessionId);
  const listed = (await history({ q: `${PREFIX} révision 0` })).page.sessions;
  expect(
    "attempt numbers follow the chain",
    second.ok &&
      listed.find((s) => s.id === r0.id)?.attempt === 1 &&
      listed.find((s) => s.id === restarted.sessionId)?.attempt === 2 &&
      listed.find((s) => s.id === second.sessionId)?.attempt === 3,
  );
  const lockedRestart = await restartSession(student.id, alger.id, locked);
  expect("locked session: restart refused", !lockedRestart.ok && lockedRestart.reason === "locked");
  const othersRestart = await restartSession(student.id, alger.id, others);
  expect("another student's session: restart refused", !othersRestart.ok && othersRestart.reason === "not-found");

  // A shuffled session with a clinical case between standalone questions
  const caseQuestions = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCase: { deletedAt: null }, exam: { module: { facultyYearId: year.id } } },
    orderBy: [{ clinicalCaseId: "asc" }, { position: "asc" }],
    select: { id: true, clinicalCaseId: true },
  });
  const byCase = new Map<string, string[]>();
  for (const q of caseQuestions) byCase.set(q.clinicalCaseId!, [...(byCase.get(q.clinicalCaseId!) ?? []), q.id]);
  const theCase = [...byCase.values()].find((ids) => ids.length >= 2);
  if (theCase) {
    const standalone = A.course.questions.map((q) => q.id).filter((id) => !theCase.includes(id));
    const shuffledId = await session({
      userId: student.id,
      facultyYearId: year.id,
      name: `${PREFIX} mélangée`,
      courseIds: [A.course.id],
      minutesAgo: 500,
      shuffle: true,
      questionIds: [standalone[0], ...theCase, ...standalone.slice(1)],
      answered: 1,
    });
    let together = true;
    let same = true;
    for (let i = 0; i < 5; i++) {
      const again = await restartSession(student.id, alger.id, shuffledId);
      if (!again.ok) return expect("shuffled restart", false);
      const ids = await sessionIdsOf(again.sessionId);
      const start = ids.indexOf(theCase[0]);
      together &&= ids.slice(start, start + theCase.length).join() === theCase.join();
      same &&= [...ids].sort().join() === (await sessionIdsOf(shuffledId)).sort().join();
    }
    expect("shuffled restart: clinical case whole and in order", together);
    expect("shuffled restart: the same questions", same);
  } else console.log("  (no clinical case with 2 questions in Alger 3A: shuffle check skipped)");

  const draft = await prisma.question.findFirst({
    where: { OR: [{ status: "DRAFT" }, { deletedAt: { not: null } }], exam: { module: { facultyYearId: year.id } } },
    select: { id: true },
  });
  if (draft) {
    const deadId = await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} disparue`, courseIds: [A.course.id], minutesAgo: 600, questionIds: [draft.id], answered: 1 });
    const empty = await restartSession(student.id, alger.id, deadId);
    expect("every question removed since: restart refused, nothing created", !empty.ok && empty.reason === "empty" && (await prisma.studySession.count({ where: { retryOfId: deadId } })) === 0);
  } else console.log("  (no draft or deleted question in Alger 3A: empty restart check skipped)");

  console.log("Delete");
  const mistakes = { ...EMPTY_FILTERS, courseIds: [C.course.id], pool: "MISTAKES" as const };
  const before = (await countSelectedQuestions(student.id, mistakes)).total;
  const wrongId = await session({
    userId: student.id,
    facultyYearId: year.id,
    name: `${PREFIX} erreurs récentes`,
    courseIds: [C.course.id],
    minutesAgo: 700,
    answeredMinutesAgo: 0,
    questionIds: C.course.questions.map((q) => q.id),
    answered: C.course.questions.length,
    correct: 0,
  });
  const withWrong = (await countSelectedQuestions(student.id, mistakes)).total;
  await prisma.userCourseStat.create({ data: { userId: student.id, courseId: C.course.id, answeredCount: 5, correctCount: 1 } });
  const deleted = await deleteSession(student.id, alger.id, wrongId);
  const after = (await countSelectedQuestions(student.id, mistakes)).total;
  expect("delete own session", deleted.ok && (await prisma.studySession.count({ where: { id: wrongId } })) === 0);
  expect("answers gone with it", (await prisma.sessionQuestion.count({ where: { sessionId: wrongId } })) === 0);
  expect("« Mes erreurs » shrinks after delete", withWrong > before && after === before, `${before} → ${withWrong} → ${after}`);
  expect("course statistics kept", (await prisma.userCourseStat.count({ where: { userId: student.id, courseId: C.course.id } })) === 1);
  const othersDelete = await deleteSession(student.id, alger.id, others);
  expect("another student's session: delete refused", !othersDelete.ok && (await prisma.studySession.count({ where: { id: others } })) === 1);
  const otherOwn = await deleteSession(other.id, alger.id, r0.id);
  expect("…and the other way round", !otherOwn.ok);
  await deleteSession(student.id, alger.id, r0.id);
  const orphan = await prisma.studySession.findUnique({ where: { id: restarted.sessionId }, select: { retryOfId: true } });
  expect("deleting the old attempt keeps the retry (retry_of_id = NULL)", orphan !== null && orphan.retryOfId === null);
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
