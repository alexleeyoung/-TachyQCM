// Session player checks: npm run player:check
//
// Calls the real services against the seeded dev branch (run `npm run seed:demo`
// first): no correction before answering, grading, counted once, exam deadline,
// drafts, extras, refusals. Everything it creates is deleted at the end and
// demo@'s course statistics are restored.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { canOpenFacultyYear } from "@/server/access";
import { finishSession, saveDraft, saveExamAnswer, selfAssessQroc, submitAnswer, submitCaseAnswers, submitQroc } from "@/server/answers";
import { getPlayerData, getQuestionBlock, getOptionStats, MIN_STATS_ANSWERS } from "@/server/player";
import { reportQuestion, saveNote, setFavorite } from "@/server/question-extras";
import { createQcmSession } from "@/server/sessions";
import { loadYearModules } from "@/server/structure";

// The player checks the URL faculty: open each session in its own faculty
async function playerData(userId: string, sessionId: string, position: number | null) {
  const s = await prisma.studySession.findUnique({ where: { id: sessionId }, select: { facultyYear: { select: { faculty: { select: { slug: true } } } } } });
  return getPlayerData(userId, s?.facultyYear.faculty.slug ?? "alger", sessionId, position);
}

const DEMO_EMAIL = "demo@tachyqcm.test";
let failures = 0;
const createdSessions: string[] = [];
const touched = { favorites: [] as string[], notes: [] as string[], reports: [] as string[] };

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function newSession(userId: string, yearId: string, courseIds: string[], timing: "PRACTICE" | "EXAM") {
  const result = await createQcmSession(userId, {
    filters: { yearId, ...EMPTY_FILTERS, courseIds },
    name: `Check – player ${timing}`,
    limit: null,
    timing,
    timeLimitMinutes: timing === "EXAM" ? 30 : null,
    shuffle: false,
  });
  if (!result.ok) throw new Error(`Session creation failed: ${result.reason}`);
  createdSessions.push(result.sessionId);
  return result.sessionId;
}

async function correctLabels(questionId: string) {
  const options = await prisma.option.findMany({ where: { questionId, isCorrect: true }, select: { label: true } });
  return options.map((o) => o.label).sort();
}

async function statOf(userId: string, questionId: string) {
  const q = await prisma.question.findUniqueOrThrow({ where: { id: questionId }, select: { courseId: true } });
  const s = await prisma.userCourseStat.findUnique({ where: { userId_courseId: { userId, courseId: q.courseId } } });
  return { answered: s?.answeredCount ?? 0, correct: s?.correctCount ?? 0 };
}

async function sessionRow(sessionId: string, questionId: string) {
  return prisma.sessionQuestion.findUniqueOrThrow({ where: { sessionId_questionId: { sessionId, questionId } } });
}

async function checkPractice(userId: string, sessionId: string) {
  console.log("Practice");
  const load = await playerData(userId, sessionId, null);
  if (load.status !== "ok") throw new Error(`player data: ${load.status}`);
  const { data } = load;
  expect("opens at question 1 with a first block", data.startPosition === 1 && data.questions.length > 0);
  expect("no correction before answering", data.questions.every((q) => q.correction === null));
  const json = JSON.stringify(data);
  expect("no isCorrect / explanation sent before answering", !json.includes('"isCorrect":true') && !json.includes("explanation"));

  const choices = data.questions.filter((q) => q.type !== "QROC" && !q.clinicalCase);
  const [first, second] = choices;
  if (!first || !second) throw new Error("Need two standalone choice questions");

  // Right answer
  const right = await correctLabels(first.questionId);
  const before = await statOf(userId, first.questionId);
  const ok = await submitAnswer(userId, { sessionId, questionId: first.questionId, selected: right, eliminated: [], confidence: "SURE", timeSpentSec: 40 });
  expect("right answer graded correct", ok.ok && ok.correction.isCorrect === true && ok.result === "correct");
  const after = await statOf(userId, first.questionId);
  expect("course stat +1 answered, +1 correct", after.answered === before.answered + 1 && after.correct === before.correct + 1);

  // P1: a second submit changes nothing
  const wrongLabel = first.options.map((o) => o.label).find((l) => !right.includes(l)) ?? "E";
  const again = await submitAnswer(userId, { sessionId, questionId: first.questionId, selected: [wrongLabel], eliminated: [], confidence: null, timeSpentSec: 1 });
  const row = await sessionRow(sessionId, first.questionId);
  expect("answer locked after validation (P1)", again.ok && again.correction.isCorrect === true && row.isCorrect === true);
  expect("stat not counted twice", (await statOf(userId, first.questionId)).answered === after.answered);

  // Concurrent submits → graded and counted once
  const beforeSecond = await statOf(userId, second.questionId);
  const input = { sessionId, questionId: second.questionId, selected: [wrongLabel], eliminated: [], confidence: null, timeSpentSec: 5 };
  await Promise.all([submitAnswer(userId, input), submitAnswer(userId, input)]);
  const afterSecond = await statOf(userId, second.questionId);
  expect("two concurrent submits counted once", afterSecond.answered === beforeSecond.answered + 1, `${beforeSecond.answered} → ${afterSecond.answered}`);
  const session = await prisma.studySession.findUniqueOrThrow({ where: { id: sessionId }, select: { correctCount: true, lastPosition: true } });
  const expectedCorrect = (await prisma.sessionQuestion.count({ where: { sessionId, isCorrect: true } }));
  expect("session correctCount matches the answers", session.correctCount === expectedCorrect);

  // Invalid selections
  const third = choices[2];
  if (third) {
    const bad = await submitAnswer(userId, { sessionId, questionId: third.questionId, selected: ["A"], eliminated: ["A"], confidence: null, timeSpentSec: 1 });
    expect("a crossed-out option can't be selected", !bad.ok && bad.reason === "selection");
    // Drafts (P5)
    await saveDraft(userId, { sessionId, questionId: third.questionId, eliminated: ["B", "D"], confidence: "GUESS" });
    const block = await getQuestionBlock(userId, sessionId, third.position);
    const saved = block.ok ? block.questions.find((q) => q.questionId === third.questionId) : undefined;
    expect("crossed-out options and confidence saved", saved?.answer.eliminated.join() === "B,D" && saved.answer.confidence === "GUESS");
  }

  // Block after answering carries the correction
  const block = await getQuestionBlock(userId, sessionId, 1);
  const answered = block.ok ? block.questions.find((q) => q.questionId === first.questionId) : undefined;
  expect("answered question comes back with its correction", answered?.correction?.correctLabels.join() === right.join());

  // QROC
  const qroc = await prisma.sessionQuestion.findFirst({ where: { sessionId, question: { questionType: "QROC" } }, select: { questionId: true } });
  if (qroc) {
    const statBefore = await statOf(userId, qroc.questionId);
    const revealed = await submitQroc(userId, { sessionId, questionId: qroc.questionId, text: "Ma réponse", timeSpentSec: 20 });
    expect("QROC reveals the model answer, not graded yet", revealed.ok && revealed.correction !== null && revealed.result === "pending");
    expect("QROC not in the stats before self-assessment", (await statOf(userId, qroc.questionId)).answered === statBefore.answered);
    await selfAssessQroc(userId, { sessionId, questionId: qroc.questionId, correct: true });
    await selfAssessQroc(userId, { sessionId, questionId: qroc.questionId, correct: false });
    const statAfter = await statOf(userId, qroc.questionId);
    expect("QROC self-assessed once", statAfter.answered === statBefore.answered + 1 && statAfter.correct === statBefore.correct + 1);
  } else expect("session has a QROC to test", false);

  // Option stats threshold (P7)
  const counts = await prisma.sessionQuestion.groupBy({ by: ["questionId"], where: { answeredAt: { not: null } }, _count: true });
  const few = counts.find((c) => c._count < MIN_STATS_ANSWERS);
  if (few) expect(`option stats hidden under ${MIN_STATS_ANSWERS} answers`, !(await getOptionStats([few.questionId])).has(few.questionId));

  // Extras
  touched.favorites.push(first.questionId);
  touched.notes.push(first.questionId);
  touched.reports.push(first.questionId);
  const hadFavorite = await prisma.favorite.count({ where: { userId, questionId: first.questionId } });
  const hadNote = await prisma.questionNote.count({ where: { userId, questionId: first.questionId } });
  const hadReport = await prisma.questionReport.count({ where: { userId, questionId: first.questionId, status: "OPEN" } });
  if (hadFavorite || hadNote || hadReport) touched.favorites.length = touched.notes.length = touched.reports.length = 0;
  else {
    await setFavorite(userId, { sessionId, questionId: first.questionId, favorite: true });
    await saveNote(userId, { sessionId, questionId: first.questionId, note: "Check note" });
    const r1 = await reportQuestion(userId, { sessionId, questionId: first.questionId, reason: "TYPO", message: "" });
    const r2 = await reportQuestion(userId, { sessionId, questionId: first.questionId, reason: "TYPO", message: "" });
    const reloaded = await getQuestionBlock(userId, sessionId, 1);
    const q = reloaded.ok ? reloaded.questions.find((x) => x.questionId === first.questionId) : undefined;
    expect("favorite and note saved", q?.favorite === true && q.note === "Check note");
    expect("one open report per question", r1.ok && !r2.ok && r2.reason === "already-reported");
  }

  // Finish twice → once
  await finishSession(userId, sessionId);
  await finishSession(userId, sessionId);
  const done = await playerData(userId, sessionId, null);
  expect("finished session opens in review mode with every correction", done.status === "ok" && done.data.session.completedAt !== null && done.data.questions.every((q) => q.correction !== null));
  const late = await submitAnswer(userId, { sessionId, questionId: second.questionId, selected: ["A"], eliminated: [], confidence: null, timeSpentSec: 1 });
  expect("no answer after the end", !late.ok && late.reason === "completed");
}

async function checkExam(userId: string, sessionId: string) {
  console.log("Exam");
  const load = await playerData(userId, sessionId, null);
  if (load.status !== "ok") throw new Error(`player data: ${load.status}`);
  expect("first opening sets the deadline", load.data.session.deadline !== null);
  const q = load.data.questions.find((x) => x.type !== "QROC");
  if (!q) throw new Error("Need a choice question");
  const right = await correctLabels(q.questionId);
  const wrong = q.options.map((o) => o.label).find((l) => !right.includes(l)) ?? "E";
  const statBefore = await statOf(userId, q.questionId);

  await saveExamAnswer(userId, { sessionId, questionId: q.questionId, selected: [wrong], eliminated: [], confidence: null, timeSpentSec: 10 });
  await saveExamAnswer(userId, { sessionId, questionId: q.questionId, selected: right, eliminated: [], confidence: null, timeSpentSec: 10 });
  const row = await sessionRow(sessionId, q.questionId);
  expect("exam answer can change before the end (P2)", row.isCorrect === true && row.timeSpentSec === 20);

  const during = await playerData(userId, sessionId, null);
  expect(
    "no correction and no result during the exam",
    during.status === "ok" && during.data.questions.every((x) => x.correction === null) && during.data.map.every((e) => e.result === null),
  );
  expect("exam answers not in the stats yet", (await statOf(userId, q.questionId)).answered === statBefore.answered);

  // Deadline passed (P3)
  await prisma.studySession.update({ where: { id: sessionId }, data: { startedAt: new Date(Date.now() - 32 * 60_000) } });
  const late = await saveExamAnswer(userId, { sessionId, questionId: q.questionId, selected: [wrong], eliminated: [], confidence: null, timeSpentSec: 1 });
  expect("answer after the deadline refused", !late.ok && late.reason === "time-up");
  const s = await prisma.studySession.findUniqueOrThrow({ where: { id: sessionId }, select: { completedAt: true } });
  expect("exam finished automatically", s.completedAt !== null);
  expect("last saved answer kept", (await sessionRow(sessionId, q.questionId)).isCorrect === true);
  await finishSession(userId, sessionId);
  const statAfter = await statOf(userId, q.questionId);
  expect("exam answers counted once at the end", statAfter.answered === statBefore.answered + 1 && statAfter.correct === statBefore.correct + 1);
}

/** "Voir les réponses" of a clinical case: one call, graded and counted once. */
async function checkCase(userId: string, sessionId: string, examSessionId: string) {
  console.log("Clinical case (one call)");
  const rows = await prisma.sessionQuestion.findMany({
    where: { sessionId, question: { clinicalCaseId: { not: null } } },
    orderBy: { position: "asc" },
    select: { questionId: true, position: true, question: { select: { clinicalCaseId: true, questionType: true, courseId: true } } },
  });
  const byCase = new Map<string, typeof rows>();
  for (const r of rows) byCase.set(r.question.clinicalCaseId!, [...(byCase.get(r.question.clinicalCaseId!) ?? []), r]);
  const [caseId, questions] = [...byCase.entries()].find(([, list]) => list.length >= 2) ?? [];
  if (!caseId || !questions) return expect("session has a clinical case of 2+ questions", false);
  const otherCase = [...byCase.entries()].find(([id]) => id !== caseId)?.[1][0];

  const [first, ...rest] = questions;
  const right = await correctLabels(first.questionId);
  const before = new Map<string, { answered: number; correct: number }>();
  for (const q of questions) before.set(q.question.courseId, await statOf(userId, q.questionId));
  const answers = [
    { questionId: first.questionId, selected: first.question.questionType === "QROC" ? [] : right, eliminated: [], confidence: null, text: first.question.questionType === "QROC" ? "Ma réponse" : "", timeSpentSec: 30 },
    // the others left empty: counted wrong (C3)
    ...rest.map((q) => ({ questionId: q.questionId, selected: [], eliminated: [], confidence: null, text: "", timeSpentSec: 30 })),
  ];

  if (otherCase) {
    const mixed = await submitCaseAnswers(userId, { sessionId, caseId, answers: [...answers, { ...answers[1], questionId: otherCase.questionId }] });
    expect("a question of another case refused", !mixed.ok && mixed.reason === "not-found");
  }
  const examTry = await submitCaseAnswers(userId, { sessionId: examSessionId, caseId, answers });
  expect("refused in an exam session", !examTry.ok);

  const result = await submitCaseAnswers(userId, { sessionId, caseId, answers });
  expect("whole case corrected in one call", result.ok && result.corrections.length === questions.length);
  if (!result.ok) return;
  const firstExpected = first.question.questionType === "QROC" ? "pending" : "correct";
  expect("answered question graded", result.corrections[0].result === firstExpected);
  expect("empty questions counted wrong", result.corrections.slice(1).every((c) => c.result === "wrong"));
  expect("corrections carry the correct labels", result.corrections.every((c) => Array.isArray(c.correction.correctLabels)));
  const saved = await prisma.sessionQuestion.findMany({ where: { sessionId, questionId: { in: questions.map((q) => q.questionId) } } });
  expect("every row saved with answeredAt and its time", saved.every((r) => r.answeredAt !== null && r.timeSpentSec === 30));

  const graded = (q: (typeof questions)[number], i: number) => !(i === 0 && q.question.questionType === "QROC");
  const expected = new Map<string, { answered: number; correct: number }>();
  questions.forEach((q, i) => {
    const b = expected.get(q.question.courseId) ?? { ...before.get(q.question.courseId)! };
    if (graded(q, i)) {
      b.answered++;
      if (i === 0) b.correct++;
    }
    expected.set(q.question.courseId, b);
  });
  let statsOk = true;
  for (const q of questions) {
    const now = await statOf(userId, q.questionId);
    const e = expected.get(q.question.courseId)!;
    if (now.answered !== e.answered || now.correct !== e.correct) statsOk = false;
  }
  expect("course stats counted once per graded question", statsOk);

  const again = await submitCaseAnswers(userId, { sessionId, caseId, answers: answers.map((a) => ({ ...a, selected: [] })) });
  expect("second call returns the stored results", again.ok && again.corrections[0].result === firstExpected);
  let unchanged = true;
  for (const q of questions) {
    const now = await statOf(userId, q.questionId);
    const e = expected.get(q.question.courseId)!;
    if (now.answered !== e.answered) unchanged = false;
  }
  expect("second call counts nothing", unchanged);
  const session = await prisma.studySession.findUniqueOrThrow({ where: { id: sessionId }, select: { correctCount: true } });
  expect("session correctCount matches the answers", session.correctCount === (await prisma.sessionQuestion.count({ where: { sessionId, isCorrect: true } })));
}

async function checkRefusals(demoId: string, sessionId: string) {
  console.log("Refusals");
  const other = await prisma.user.findFirstOrThrow({ where: { email: { endsWith: "@tachyqcm.test" }, id: { not: demoId }, role: "USER" }, select: { id: true } });
  expect("another student's session → not found", (await playerData(other.id, sessionId, null)).status === "not-found");

  const sessions = await prisma.studySession.findMany({ where: { user: { email: { endsWith: "@tachyqcm.test" }, role: "USER" } }, select: { id: true, userId: true, facultyYearId: true } });
  for (const s of sessions) {
    if (await canOpenFacultyYear(s.userId, s.facultyYearId)) continue;
    expect("session of an expired year → locked", (await playerData(s.userId, s.id, null)).status === "locked");
    return;
  }
  expect("found a locked session to test", false);
}

async function main() {
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { faculty: { slug: "alger" }, studyYear: { slug: "3a" } }, select: { id: true } });
  const stats = await prisma.userCourseStat.findMany({ where: { userId: demo.id } });
  try {
    const modules = await loadYearModules(year.id);
    const courseIds = modules.flatMap((m) => m.courses.map((c) => c.id));
    await checkPractice(demo.id, await newSession(demo.id, year.id, courseIds, "PRACTICE"));
    const examId = await newSession(demo.id, year.id, courseIds, "EXAM");
    await checkCase(demo.id, await newSession(demo.id, year.id, courseIds, "PRACTICE"), examId);
    await checkExam(demo.id, examId);
    await checkRefusals(demo.id, createdSessions[0]);
  } finally {
    // Restore demo@'s statistics exactly as they were
    await prisma.$transaction([
      prisma.userCourseStat.deleteMany({ where: { userId: demo.id } }),
      prisma.userCourseStat.createMany({ data: stats }),
    ]);
    if (touched.favorites.length) await prisma.favorite.deleteMany({ where: { userId: demo.id, questionId: { in: touched.favorites } } });
    if (touched.notes.length) await prisma.questionNote.deleteMany({ where: { userId: demo.id, questionId: { in: touched.notes } } });
    if (touched.reports.length) await prisma.questionReport.deleteMany({ where: { userId: demo.id, questionId: { in: touched.reports } } });
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    if (createdSessions.length > 0) {
      await prisma.studySession.deleteMany({ where: { id: { in: createdSessions } } });
      console.log(`\nCleaned up ${createdSessions.length} test sessions (stats, favorites, notes, reports restored).`);
    }
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll player checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
