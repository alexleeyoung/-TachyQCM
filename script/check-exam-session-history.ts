// "Anciennes sessions par examen" checks: npm run exam-session-history:check
//
// Calls the real service against the seeded dev branch (dev branch only). A temporary student
// subscribed to Alger 3A gets ~30 exam sessions (one exam or several, in a chosen order, answered
// or not), a few QCM sessions, one Oran exam session and one in an Alger year they don't have
// (locked); another temporary student gets one exam session. Everything is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { examLabel } from "@/lib/sessions/exams";
import { HISTORY_PAGE_SIZE } from "@/lib/sessions/history";
import type { Params } from "@/lib/sessions/url";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { getExamHistory, getQcmHistory } from "@/server/session-history";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-exam-history";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

async function tempUser(name: string) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date() },
    select: { id: true },
  });
}

interface FixtureExam {
  id: string;
  moduleId: string;
  moduleName: string;
  examYear: number;
  period: string;
  kind: string;
  questionIds: string[];
}

interface SessionSpec {
  userId: string;
  facultyYearId: string;
  name: string;
  minutesAgo: number;
  /** Exams in the chosen order; their questions follow that order. */
  exams: FixtureExam[];
  mode?: "BY_QCM" | "BY_EXAM";
  answered?: number;
  correct?: number;
}

async function session(spec: SessionSpec): Promise<string> {
  const at = new Date(Date.now() - spec.minutesAgo * 60_000);
  const questionIds = spec.exams.flatMap((e) => e.questionIds);
  const answered = spec.answered ?? 0;
  const s = await prisma.studySession.create({
    data: {
      userId: spec.userId,
      facultyYearId: spec.facultyYearId,
      name: spec.name,
      mode: spec.mode ?? "BY_EXAM",
      timing: "PRACTICE",
      questionsCount: questionIds.length + 10, // never "done" by accident
      correctCount: spec.correct ?? 0,
      createdAt: at,
      updatedAt: at,
      exams: spec.mode === "BY_QCM" ? undefined : { create: spec.exams.map((e) => ({ examId: e.id })) },
      questions: {
        create: questionIds.map((questionId, i) => ({
          questionId,
          position: i + 1,
          ...(i < answered ? { answeredAt: at, selectedOptions: ["A"], isCorrect: i < (spec.correct ?? 0) } : {}),
        })),
      },
    },
    select: { id: true },
  });
  return s.id;
}

async function loadExams(facultyYearId: string, take: number): Promise<FixtureExam[]> {
  const exams = await prisma.exam.findMany({
    where: { module: { facultyYearId }, questions: { some: { status: "PUBLISHED", deletedAt: null } } },
    orderBy: [{ module: { sortOrder: "asc" } }, { examYear: "desc" }],
    take: 40,
    select: {
      id: true,
      moduleId: true,
      examYear: true,
      period: true,
      kind: true,
      module: { select: { name: true } },
      questions: { where: { status: "PUBLISHED", deletedAt: null }, orderBy: { position: "asc" }, take: 3, select: { id: true } },
    },
  });
  return exams.slice(0, take).map((e) => ({
    id: e.id,
    moduleId: e.moduleId,
    moduleName: e.module.name,
    examYear: e.examYear,
    period: e.period,
    kind: e.kind,
    questionIds: e.questions.map((q) => q.id),
  }));
}

/** Three exams: X and Y of one module when possible, Z of another module. */
function pickExams(exams: FixtureExam[]): [FixtureExam, FixtureExam, FixtureExam] {
  const X = exams[0];
  const Z = exams.find((e) => e.moduleId !== X.moduleId);
  const Y = exams.find((e) => e !== X && e !== Z);
  if (!Z || !Y) throw new Error("Seed: three Alger 3A exams with published questions, in two modules, needed");
  return [X, Y, Z];
}

const ids = (page: { sessions: { id: string }[] }) => page.sessions.map((s) => s.id);

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const [X, Y, Z] = pickExams(await loadExams(year.id, 40));
  const otherYear = await prisma.facultyYear.findFirstOrThrow({
    where: { facultyId: alger.id, studyYear: { slug: { notIn: ["3a", "residanat"] } } },
    select: { id: true },
  });
  const [lockedExam] = await loadExams(otherYear.id, 1);
  const oranYear = await prisma.facultyYear.findFirst({ where: { faculty: { slug: "oran" }, studyYear: { slug: "3a" } }, select: { id: true } });
  const [oranExam] = oranYear ? await loadExams(oranYear.id, 1) : [];

  const student = await tempUser("student");
  const other = await tempUser("other");
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId: student.id, facultyYearId: year.id, source: "ADMIN_GRANT", startsAt: new Date(now - 86_400_000), expiresAt: new Date(now + 300 * 86_400_000) },
  });

  // 22 single-exam X sessions, the first 6 started; 5 sessions Z then X; one X, Y, Z
  let minutes = 10;
  const singles: string[] = [];
  for (let i = 0; i < 22; i++) {
    singles.push(
      await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} examen ${i}`, minutesAgo: minutes++, exams: [X], answered: i < 6 ? 2 : 0, correct: i < 6 ? 1 : 0 }),
    );
  }
  const zThenX: string[] = [];
  for (let i = 0; i < 5; i++) {
    zThenX.push(await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} blanc ${i}`, minutesAgo: minutes++, exams: [Z, X] }));
  }
  const three = await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} Révision générale`, minutesAgo: minutes++, exams: [X, Y, Z] });
  const sameModule = X.moduleId === Y.moduleId ? await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} même module`, minutesAgo: minutes++, exams: [Y, X] }) : null;
  const locked = await session({ userId: student.id, facultyYearId: otherYear.id, name: `${PREFIX} ancienne année`, minutesAgo: minutes++, exams: lockedExam ? [lockedExam] : [] });
  const qcm: string[] = [];
  for (let i = 0; i < 3; i++) qcm.push(await session({ userId: student.id, facultyYearId: year.id, name: `${PREFIX} qcm ${i}`, minutesAgo: 1 + i, exams: [X], mode: "BY_QCM" }));
  const oran = oranExam && oranYear ? await session({ userId: student.id, facultyYearId: oranYear.id, name: `${PREFIX} oran`, minutesAgo: 5, exams: [oranExam] }) : null;
  const others = await session({ userId: other.id, facultyYearId: year.id, name: `${PREFIX} autre`, minutesAgo: 6, exams: [X] });
  const expectedAll = 22 + 5 + 1 + (sameModule ? 1 : 0) + 1;

  const accessible = await getAccessibleFacultyYearIds(student.id, alger.id);
  const history = (params: Params = {}) => getExamHistory(student.id, alger.id, year.id, accessible, params);

  console.log("Scope and pages");
  const first = await history();
  expect("every exam session of the year + the locked one", first.page.totalAll === expectedAll, `${first.page.totalAll} vs ${expectedAll}`);
  expect(`page 1 holds ${HISTORY_PAGE_SIZE}`, first.page.sessions.length === HISTORY_PAGE_SIZE);
  const all = [...ids(first.page), ...ids((await history({ page: "2" })).page)];
  expect("pages cover every session once", new Set(all).size === expectedAll && all.length === expectedAll);
  expect("newest first", first.page.sessions[0].name === `${PREFIX} examen 0`, first.page.sessions[0].name);
  expect("QCM sessions not listed", qcm.every((id) => !all.includes(id)));
  const qcmView = await getQcmHistory(student.id, alger.id, year.id, accessible, {});
  expect("QCM list: only the QCM sessions", qcmView.page.totalAll === qcm.length && ids(qcmView.page).every((id) => qcm.includes(id)), String(qcmView.page.totalAll));
  expect("QCM list rows carry no exams", qcmView.page.sessions.every((s) => s.mode === "qcm" && s.exams.length === 0));
  if (oran) expect("Oran session not listed in Alger", !all.includes(oran));
  expect("another student's session not listed", !all.includes(others));
  const lockedView = await history({ status: "locked" });
  expect("locked session listed as locked", ids(lockedView.page).join() === locked, ids(lockedView.page).join());
  const otherView = await getExamHistory(other.id, alger.id, year.id, await getAccessibleFacultyYearIds(other.id, alger.id), {});
  expect("other student sees only their own", otherView.page.totalAll === 1);

  console.log("Exams of a session");
  const zx = (await history({ q: `${PREFIX} blanc 0` })).page.sessions.find((s) => s.id === zThenX[0]);
  expect("exams in the chosen order (Z then X)", zx?.exams.map((e) => e.id).join() === [Z.id, X.id].join(), zx?.exams.map((e) => e.id).join());
  expect("catalog labels", zx?.exams[0].label === examLabel(Z) && zx.exams[1].label === examLabel(X), zx?.exams[0].label);
  expect("modules of the exams", zx !== undefined && new Set(zx.modules.map((m) => m.id)).size === new Set([Z.moduleId, X.moduleId]).size);
  const threeRow = (await history({ q: "revision generale" })).page.sessions;
  expect("three exams, chosen order", threeRow.length === 1 && threeRow[0].exams.map((e) => e.id).join() === [X.id, Y.id, Z.id].join());

  console.log("Search");
  expect("name, accent-insensitive", ids((await history({ q: "révision GÉNÉRALE" })).page).join() === three);
  const byModule = await history({ q: plain(Z.moduleName) });
  expect("module name", [three, ...zThenX].every((id) => ids(byModule.page).includes(id)), String(byModule.page.total));
  // With the module: X may share Z's year, and then the matches spread over two pages
  const byYear = await history({ q: `${plain(Z.moduleName)} ${Z.examYear}` });
  expect("exam year (with the module)", [three, ...zThenX].every((id) => ids(byYear.page).includes(id)), String(byYear.page.total));
  const yearOnly = await history({ q: String(Z.examYear) });
  const directYear = await prisma.studySession.count({
    where: { userId: student.id, mode: "BY_EXAM", facultyYearId: year.id, exams: { some: { exam: { examYear: Z.examYear } } } },
  });
  expect("exam year alone: same total as a direct count", yearOnly.page.total === directYear, `${yearOnly.page.total} vs ${directYear}`);
  const byPeriod = await history({ q: `${plain(Z.moduleName)} ${Z.period.toLowerCase()}` });
  expect("period (with the module)", [three, ...zThenX].every((id) => ids(byPeriod.page).includes(id)), String(byPeriod.page.total));
  expect("no match", (await history({ q: "zzzz-introuvable" })).page.total === 0);

  console.log("Modules and composition");
  const anyZ = await history({ modules: Z.moduleId });
  expect("at least one module", anyZ.page.total === 6, String(anyZ.page.total));
  const both = await history({ modules: `${Z.moduleId},${X.moduleId}`, match: "all" });
  expect("every chosen module", both.page.total === 6, String(both.page.total));
  const multiCount = 5 + 1 + (sameModule ? 1 : 0);
  const multi = await history({ mix: "multi" });
  expect("mix=multi = sessions of 2 exams or more", multi.page.total === multiCount, String(multi.page.total));
  if (sameModule) expect("…even of one module", ids(multi.page).includes(sameModule));
  const single = await history({ mix: "single" });
  expect("mix=single", single.page.total === expectedAll - multiCount, String(single.page.total));
  expect("combo= ignored, no combination facets", (await history({ combo: `${X.moduleId}+${Z.moduleId}` })).state.combos.length === 0 && first.page.facets.combos.length === 0);
  expect("QCM value mix=mixed ignored", (await history({ mix: "mixed" })).state.mix === null);

  console.log("Facets vs direct counts");
  const examCounts = await prisma.sessionExam.groupBy({
    by: ["sessionId"],
    where: { session: { userId: student.id, mode: "BY_EXAM", facultyYear: { facultyId: alger.id } } },
    _count: { examId: true },
  });
  // The Oran session is out of Alger; the locked one has 0 or 1 exam
  const directMulti = examCounts.filter((c) => c._count.examId >= 2).length;
  expect("byMix.mixed", first.page.facets.byMix.mixed === directMulti, `${first.page.facets.byMix.mixed} vs ${directMulti}`);
  expect("byMix.single", first.page.facets.byMix.single === expectedAll - directMulti);
  const directZ = await prisma.studySession.count({ where: { userId: student.id, mode: "BY_EXAM", facultyYearId: year.id, exams: { some: { exam: { moduleId: Z.moduleId } } } } });
  expect("module chip count", first.page.facets.byModule[Z.moduleId] === directZ, `${first.page.facets.byModule[Z.moduleId]} vs ${directZ}`);
  expect("status: started", first.page.facets.byStatus.started === 6, String(first.page.facets.byStatus.started));

  console.log("Sort");
  const byName = await history({ sort: "name" });
  const names = byName.page.sessions.map((s) => s.name);
  expect("name A → Z", names.every((n, i) => i === 0 || names[i - 1].localeCompare(n, "fr", { sensitivity: "base" }) <= 0));
  const score = await history({ sort: "score" });
  expect("lowest score first: started ones first", score.page.sessions.slice(0, 6).every((s) => singles.slice(0, 6).includes(s.id)));
}

async function cleanup() {
  // Users cascade to their subscriptions, sessions, exam rows and answers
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
    console.log(failures === 0 ? "All exam session history checks passed." : `${failures} check(s) failed.`);
    await prisma.$disconnect();
    process.exit(failures === 0 ? 0 : 1);
  });
