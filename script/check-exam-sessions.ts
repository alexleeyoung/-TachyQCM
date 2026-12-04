// "Session par examen" checks: npm run exam-sessions:check
//
// Calls the real src/server code against the seeded dev branch (run
// `npm run seed:demo` first): exam catalog counts, BY_EXAM session order,
// clinical cases whole, SessionExam rows, the player opening it, refusals;
// Part 4: progress per exam against the real answers, Reprendre id, and
// "Refaire mes erreurs" (wrong latest answers only, clinical cases whole).
// Every session it creates is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { MAX_SESSION_EXAMS, createExamSessionSchema, type CreateExamSessionInput } from "@/lib/validations/session";
import { canOpenFacultyYear } from "@/server/access";
import { getPlayerData } from "@/server/player";
import { createExamMistakesSession, createExamSession, getExamProgress } from "@/server/sessions";
// `use cache` only works inside Next: load the catalog uncached here
import { loadYearExams } from "@/server/structure";

// The player checks the URL faculty: open each session in its own faculty
async function playerData(userId: string, sessionId: string, position: number | null) {
  const s = await prisma.studySession.findUnique({ where: { id: sessionId }, select: { facultyYear: { select: { faculty: { select: { slug: true } } } } } });
  return getPlayerData(userId, s?.facultyYear.faculty.slug ?? "alger", sessionId, position);
}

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

function input(yearId: string, examIds: string[], over: Partial<CreateExamSessionInput> = {}): CreateExamSessionInput {
  return { yearId, examIds, name: "", timing: "PRACTICE", timeLimitMinutes: null, ...over };
}

async function create(userId: string, value: CreateExamSessionInput) {
  const result = await createExamSession(userId, value);
  if (result.ok) created.push(result.sessionId);
  return result;
}

/** Expected session order, computed independently: exams in order, then the exam's own order. */
async function expectedQuestionIds(examIds: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const examId of examIds) {
    const questions = await prisma.question.findMany({
      where: { examId, status: "PUBLISHED", deletedAt: null },
      select: { id: true, position: true, clinicalCase: { select: { position: true } } },
    });
    questions.sort(
      (a, b) =>
        (a.clinicalCase?.position ?? a.position) - (b.clinicalCase?.position ?? b.position) ||
        (a.clinicalCase ? a.position : 0) - (b.clinicalCase ? b.position : 0) ||
        a.id.localeCompare(b.id),
    );
    ids.push(...questions.map((q) => q.id));
  }
  return ids;
}

async function sessionQuestionIds(sessionId: string): Promise<string[]> {
  const rows = await prisma.sessionQuestion.findMany({ where: { sessionId }, orderBy: { position: "asc" }, select: { questionId: true } });
  return rows.map((r) => r.questionId);
}

async function checkCatalog(yearId: string) {
  console.log("Exam catalog");
  const catalog = await loadYearExams(yearId);
  expect("the year has exams", catalog.length > 0, String(catalog.length));

  const real = await prisma.question.groupBy({
    by: ["examId"],
    where: { status: "PUBLISHED", deletedAt: null, exam: { module: { facultyYearId: yearId } } },
    _count: { _all: true },
  });
  const realCounts = new Map(real.map((r) => [r.examId, r._count._all]));
  expect(
    "question counts = published, non-deleted questions",
    catalog.every((e) => realCounts.get(e.id) === e.questionCount),
  );
  expect("exams without published questions are hidden", catalog.length === realCounts.size, `${catalog.length} vs ${realCounts.size}`);
  expect(
    "type counts add up to the question count",
    catalog.every((e) => Object.values(e.typeCounts).reduce((n, c) => n + c, 0) === e.questionCount),
  );
  expect("clinical cases counted", catalog.some((e) => e.caseCount > 0 && e.typeCounts.CAS_CLINIQUE > 0));
  expect("course ids listed", catalog.every((e) => e.courseIds.length > 0));
  expect(
    "newest exams first",
    catalog.every((e, i) => i === 0 || catalog[i - 1].examYear >= e.examYear),
  );
  return catalog;
}

interface ExpectedProgress {
  answered: number;
  correct: number;
  wrong: number;
  open: string | null;
}

/** Progress per exam computed in JS from the raw rows, independently of the SQL. */
async function expectedProgress(userId: string, yearId: string): Promise<Map<string, ExpectedProgress>> {
  const answers = await prisma.sessionQuestion.findMany({
    where: {
      session: { userId },
      answeredAt: { not: null },
      question: { status: "PUBLISHED", deletedAt: null, exam: { module: { facultyYearId: yearId } } },
    },
    select: { questionId: true, isCorrect: true, answeredAt: true, question: { select: { examId: true } } },
  });
  const latest = new Map<string, (typeof answers)[number]>();
  for (const a of answers) {
    const prev = latest.get(a.questionId);
    if (!prev || a.answeredAt! > prev.answeredAt!) latest.set(a.questionId, a);
  }
  const byExam = new Map<string, ExpectedProgress>();
  const get = (examId: string) => byExam.get(examId) ?? byExam.set(examId, { answered: 0, correct: 0, wrong: 0, open: null }).get(examId)!;
  for (const a of latest.values()) {
    const p = get(a.question.examId);
    p.answered++;
    if (a.isCorrect === true) p.correct++;
    if (a.isCorrect === false) p.wrong++;
  }

  const sessions = await prisma.studySession.findMany({
    where: { userId, facultyYearId: yearId, mode: "BY_EXAM", completedAt: null },
    orderBy: { updatedAt: "desc" },
    select: { id: true, exams: { select: { examId: true } } },
  });
  for (const session of sessions) {
    if (session.exams.length !== 1) continue;
    const p = get(session.exams[0].examId);
    p.open ??= session.id;
  }
  return byExam;
}

async function checkProgress(userId: string, yearId: string) {
  console.log("Progress per exam");
  const [actual, expected] = await Promise.all([getExamProgress(userId, yearId), expectedProgress(userId, yearId)]);
  const byExam = new Map(actual.map((p) => [p.examId, p]));
  const touched = [...expected.entries()].filter(([, e]) => e.answered > 0 || e.open);
  expect("demo@ has answers on some exams", touched.length > 0, String(touched.length));
  const mismatches = touched.filter(([examId, e]) => {
    const a = byExam.get(examId);
    return !a || a.answered !== e.answered || a.correct !== e.correct || a.wrong !== e.wrong || a.openSessionId !== e.open;
  });
  expect("answered / correct / wrong / open session match the real answers", mismatches.length === 0, mismatches.map(([id]) => id).join());
  expect("no extra exam in the progress", actual.every((p) => expected.has(p.examId)));
  return actual;
}

/** Expected "Refaire mes erreurs" questions: latest answer wrong, cases completed, exam order. */
async function expectedMistakes(userId: string, examId: string): Promise<string[]> {
  const all = await expectedQuestionIds([examId]);
  const answers = await prisma.sessionQuestion.findMany({
    where: { session: { userId }, answeredAt: { not: null }, questionId: { in: all } },
    select: { questionId: true, isCorrect: true, answeredAt: true },
    orderBy: { answeredAt: "desc" },
  });
  const latest = new Map<string, boolean | null>();
  for (const a of answers) if (!latest.has(a.questionId)) latest.set(a.questionId, a.isCorrect);
  const questions = await prisma.question.findMany({ where: { id: { in: all } }, select: { id: true, clinicalCaseId: true } });
  const caseOf = new Map(questions.map((q) => [q.id, q.clinicalCaseId]));
  const wrongCases = new Set(all.filter((id) => latest.get(id) === false && caseOf.get(id)).map((id) => caseOf.get(id)));
  return all.filter((id) => latest.get(id) === false || wrongCases.has(caseOf.get(id)));
}

async function checkMistakes(userId: string, yearId: string, catalog: { id: string; examYear: number }[]) {
  console.log("Refaire mes erreurs");
  const progress = await getExamProgress(userId, yearId);
  const withWrong = progress.find((p) => p.wrong > 0);
  if (!withWrong) {
    expect("demo@ has an exam with wrong answers", false);
    return;
  }
  const result = await createExamMistakesSession(userId, { yearId, examId: withWrong.examId });
  if (!result.ok) {
    expect("mistakes session created", false, result.reason);
    return;
  }
  created.push(result.sessionId);
  const s = await prisma.studySession.findUniqueOrThrow({
    where: { id: result.sessionId },
    select: { mode: true, timing: true, name: true, questionsCount: true, examYearFrom: true, exams: { select: { examId: true } } },
  });
  const ids = await sessionQuestionIds(result.sessionId);
  const expected = await expectedMistakes(userId, withWrong.examId);
  expect("only the wrong latest answers, cases whole, in exam order", ids.join() === expected.join(), `${ids.length} vs ${expected.length}`);
  expect(`at least the ${withWrong.wrong} wrong questions`, ids.length >= withWrong.wrong && s.questionsCount === ids.length);
  expect("BY_EXAM practice session with its SessionExam row", s.mode === "BY_EXAM" && s.timing === "PRACTICE" && s.exams.length === 1 && s.exams[0].examId === withWrong.examId);
  expect("named 'Erreurs · …'", s.name.startsWith("Erreurs · "), s.name);
  expect("exam year saved", s.examYearFrom === catalog.find((e) => e.id === withWrong.examId)?.examYear);

  const clean = progress.find((p) => p.answered > 0 && p.wrong === 0);
  if (clean) {
    const none = await createExamMistakesSession(userId, { yearId, examId: clean.examId });
    expect("an exam without wrong answers → nothing created", !none.ok && none.reason === "empty");
  } else console.log("  – every answered exam has a mistake: 'empty' not exercised");

  const otherYearExam = await prisma.exam.findFirstOrThrow({ where: { module: { facultyYearId: { not: yearId } } }, select: { id: true } });
  const refused = await createExamMistakesSession(userId, { yearId, examId: otherYearExam.id });
  expect("an exam of another year is refused", !refused.ok && refused.reason === "exams");
}

async function main() {
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL }, select: { id: true } });
  const year3a = await prisma.facultyYear.findFirstOrThrow({ where: { faculty: { slug: "alger" }, studyYear: { slug: "3a" } }, select: { id: true } });
  expect("demo@ can open 3ème année", await canOpenFacultyYear(demo.id, year3a.id));

  const catalog = await checkCatalog(year3a.id);
  await checkProgress(demo.id, year3a.id);
  const withCase = catalog.find((e) => e.caseCount > 0);
  const others = catalog.filter((e) => e.id !== withCase?.id);
  if (!withCase || others.length < 2) throw new Error("Demo exams missing: run npm run seed:demo");

  console.log("Session from one exam");
  const single = await create(demo.id, input(year3a.id, [withCase.id]));
  if (single.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({
      where: { id: single.sessionId },
      select: { name: true, mode: true, shuffle: true, questionsCount: true, examYearFrom: true, examYearTo: true, exams: { select: { examId: true } } },
    });
    const ids = await sessionQuestionIds(single.sessionId);
    expect("BY_EXAM, not shuffled", s.mode === "BY_EXAM" && !s.shuffle);
    expect(`questionsCount = catalog count (${withCase.questionCount})`, s.questionsCount === withCase.questionCount && ids.length === s.questionsCount);
    expect("questions in exam order, clinical case whole and in order", ids.join() === (await expectedQuestionIds([withCase.id])).join());
    expect("one SessionExam row", s.exams.length === 1 && s.exams[0].examId === withCase.id);
    expect("exam-year range = the exam's year", s.examYearFrom === withCase.examYear && s.examYearTo === withCase.examYear);
    expect("generated name", s.name.length > 0 && s.name.includes(String(withCase.examYear)), s.name);

    const load = await playerData(demo.id, single.sessionId, null);
    expect("the player opens it at question 1", load.status === "ok" && load.data.startPosition === 1 && load.data.questions.length > 0);

    const progress = await getExamProgress(demo.id, year3a.id);
    expect("Reprendre points to this new unfinished session", progress.find((p) => p.examId === withCase.id)?.openSessionId === single.sessionId);
  } else expect("single-exam session created", false, single.reason);

  console.log("Session from several exams, in the chosen order");
  const chosen = [others[1].id, withCase.id, others[0].id];
  const multi = await create(demo.id, input(year3a.id, chosen, { timing: "EXAM", timeLimitMinutes: 120, name: "Check – plusieurs examens" }));
  if (multi.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({
      where: { id: multi.sessionId },
      select: { timing: true, timeLimitMinutes: true, questionsCount: true, exams: { select: { examId: true } } },
    });
    const expected = await expectedQuestionIds(chosen);
    expect("questions follow the chosen exam order", (await sessionQuestionIds(multi.sessionId)).join() === expected.join());
    expect("questionsCount = sum of the exams", s.questionsCount === expected.length);
    expect("three SessionExam rows", s.exams.length === 3 && chosen.every((id) => s.exams.some((e) => e.examId === id)));
    expect("exam mode and time saved", s.timing === "EXAM" && s.timeLimitMinutes === 120);

    const again = await create(demo.id, input(year3a.id, chosen, { name: "Check – plusieurs examens" }));
    if (again.ok) {
      const name = (await prisma.studySession.findUniqueOrThrow({ where: { id: again.sessionId }, select: { name: true } })).name;
      expect("a taken name gets ' (2)'", name === "Check – plusieurs examens (2)", name);
    }
  } else expect("multi-exam session created", false, multi.reason);

  await checkMistakes(demo.id, year3a.id, catalog);
  // The multi-exam sessions above must not count as "en cours" for one card
  await checkProgress(demo.id, year3a.id);

  console.log("Refusals");
  const otherYearExam = await prisma.exam.findFirstOrThrow({ where: { module: { facultyYearId: { not: year3a.id } } }, select: { id: true } });
  const mixed = await createExamSession(demo.id, input(year3a.id, [withCase.id, otherYearExam.id]));
  expect("an exam of another year is refused", !mixed.ok && mixed.reason === "exams");

  // Same level, other faculty: Oran's 3A exam in Alger's 3A session (and its mistakes session)
  const oranExam = await prisma.exam.findFirst({
    where: { module: { facultyYear: { faculty: { slug: "oran" }, studyYear: { slug: "3a" } } } },
    select: { id: true },
  });
  if (oranExam) {
    const cross = await createExamSession(demo.id, input(year3a.id, [withCase.id, oranExam.id]));
    expect("an exam of Oran's 3A is refused in Alger's 3A", !cross.ok && cross.reason === "exams");
    const crossMistakes = await createExamMistakesSession(demo.id, { yearId: year3a.id, examId: oranExam.id });
    expect("an Oran exam is refused for Alger's mistakes session", !crossMistakes.ok && crossMistakes.reason === "exams");
  } else expect("Oran 3A has an exam (seed)", false);

  const unknown = await createExamSession(demo.id, input(year3a.id, ["not-an-exam"]));
  expect("an unknown exam is refused", !unknown.ok && unknown.reason === "exams");

  const emptyExam = await prisma.exam.findFirst({
    where: { module: { facultyYearId: year3a.id }, questions: { none: { status: "PUBLISHED", deletedAt: null } } },
    select: { id: true },
  });
  if (emptyExam) {
    const empty = await createExamSession(demo.id, input(year3a.id, [emptyExam.id]));
    expect("an exam without published questions → nothing created", !empty.ok && empty.reason === "empty");
  } else console.log("  – no 3A exam without published questions in the seed: 'empty' not exercised");

  const tooMany = Array.from({ length: MAX_SESSION_EXAMS + 1 }, (_, i) => `exam${i}`);
  expect(`${MAX_SESSION_EXAMS + 1} exams refused by validation`, !createExamSessionSchema.safeParse(input(year3a.id, tooMany)).success);
  expect("no exam refused by validation", !createExamSessionSchema.safeParse(input(year3a.id, [])).success);

  const students = await prisma.user.findMany({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  let lockedChecked = false;
  for (const s of students) {
    if (await canOpenFacultyYear(s.id, year3a.id)) continue;
    const locked = await createExamSession(s.id, input(year3a.id, [withCase.id]));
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
    console.log(failures === 0 ? "\nAll exam-session checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
