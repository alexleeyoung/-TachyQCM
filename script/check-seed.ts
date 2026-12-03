// Seed checks: npm run seed:check
// Verifies the data rules of context/features/seed-spec.md on the seeded database.

import { spawnSync } from "node:child_process";

import { createSeedClient } from "../prisma/seed-client";

const prisma = createSeedClient();
let failures = 0;

async function check(name: string, fn: () => Promise<string[]>) {
  try {
    const problems = await fn();
    if (problems.length === 0) {
      console.log(`✔ ${name}`);
      return;
    }
    failures++;
    console.error(`✘ ${name} (${problems.length})`);
    problems.slice(0, 5).forEach((p) => console.error(`  - ${p}`));
  } catch (e) {
    failures++;
    console.error(`✘ ${name}\n  ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function optionSets() {
  const questions = await prisma.question.findMany({
    select: { id: true, questionType: true, answerText: true, options: { select: { label: true, isCorrect: true } } },
  });
  return questions.flatMap((q) => {
    const correct = q.options.filter((o) => o.isCorrect).length;
    const labels = new Set(q.options.map((o) => o.label));
    if (q.questionType === "QROC") return q.options.length === 0 && q.answerText ? [] : [`QROC ${q.id}`];
    if (labels.size !== q.options.length) return [`duplicate labels on ${q.id}`];
    if (q.questionType === "QCS" && correct !== 1) return [`QCS ${q.id} has ${correct} correct`];
    if (q.questionType === "QCM" && correct < 2) return [`QCM ${q.id} has ${correct} correct`];
    return [];
  });
}

async function subscriptionSources() {
  const subs = await prisma.subscription.findMany({ select: { id: true, source: true, approvalCodeId: true, paymentId: true, grantedById: true } });
  return subs.flatMap((s) => {
    const ok =
      (s.source === "CODE" && s.approvalCodeId && !s.paymentId) ||
      (s.source === "PAYMENT" && s.paymentId && !s.approvalCodeId) ||
      (s.source === "RECEIPT" && !s.approvalCodeId && !s.paymentId) ||
      (s.source === "ADMIN_GRANT" && !s.approvalCodeId && !s.paymentId && s.grantedById);
    return ok ? [] : [`subscription ${s.id} (${s.source})`];
  });
}

async function answeredRows() {
  return prisma.sessionQuestion.findMany({
    where: { answeredAt: { not: null } },
    select: {
      sessionId: true, questionId: true, selectedOptions: true, isCorrect: true, answeredAt: true,
      session: { select: { userId: true } },
      question: { select: { questionType: true, courseId: true, options: { select: { label: true, isCorrect: true } } } },
    },
  });
}

async function gradingMatches() {
  const rows = await answeredRows();
  return rows.flatMap((r) => {
    if (r.question.questionType === "QROC") return [];
    const correct = r.question.options.filter((o) => o.isCorrect).map((o) => o.label);
    const expected = correct.length === r.selectedOptions.length && correct.every((l) => r.selectedOptions.includes(l));
    return expected === r.isCorrect ? [] : [`session ${r.sessionId} question ${r.questionId}`];
  });
}

async function sessionCounters() {
  const sessions = await prisma.studySession.findMany({
    select: {
      id: true, name: true, questionsCount: true, correctCount: true, lastPosition: true, startedAt: true, completedAt: true,
      questions: { select: { position: true, isCorrect: true, answeredAt: true } },
    },
  });
  return sessions.flatMap((s) => {
    const answered = s.questions.filter((q) => q.answeredAt);
    const lastPosition = Math.max(0, ...answered.map((q) => q.position));
    const problems = [
      s.questionsCount !== s.questions.length && "questionsCount",
      s.correctCount !== answered.filter((q) => q.isCorrect).length && "correctCount",
      s.lastPosition !== lastPosition && "lastPosition",
      (answered.length > 0) !== (s.startedAt !== null) && "startedAt",
      (answered.length === s.questions.length) !== (s.completedAt !== null) && "completedAt",
    ].filter(Boolean);
    return problems.length ? [`"${s.name}" (${s.id}): ${problems.join(", ")}`] : [];
  });
}

async function courseStats() {
  const rows = await answeredRows();
  const expected = new Map<string, { answered: number; correct: number }>();
  for (const r of rows) {
    const key = `${r.session.userId}|${r.question.courseId}`;
    const e = expected.get(key) ?? { answered: 0, correct: 0 };
    e.answered += 1;
    if (r.isCorrect) e.correct += 1;
    expected.set(key, e);
  }
  const stats = await prisma.userCourseStat.findMany();
  const problems = stats.flatMap((s) => {
    const e = expected.get(`${s.userId}|${s.courseId}`);
    expected.delete(`${s.userId}|${s.courseId}`);
    return e && e.answered === s.answeredCount && e.correct === s.correctCount ? [] : [`stat ${s.userId}|${s.courseId}`];
  });
  return [...problems, ...[...expected.keys()].map((k) => `missing stat ${k}`)];
}

async function noDraftInSessions() {
  const n = await prisma.sessionQuestion.count({ where: { question: { status: "DRAFT" } } });
  return n === 0 ? [] : [`${n} session questions are drafts`];
}

async function courseMatchesExamModule() {
  const questions = await prisma.question.findMany({
    select: { id: true, course: { select: { moduleId: true } }, exam: { select: { moduleId: true } } },
  });
  return questions.filter((q) => q.course.moduleId !== q.exam.moduleId).map((q) => `question ${q.id}`);
}

/** A subscription and its code / payment are on the same faculty year; new codes carry their faculty's code. */
async function facultyYearLinks() {
  const subs = await prisma.subscription.findMany({
    select: { id: true, facultyYearId: true, approvalCode: { select: { facultyYearId: true } }, payment: { select: { facultyYearId: true } } },
  });
  const errors = subs
    .filter((s) => (s.approvalCode && s.approvalCode.facultyYearId !== s.facultyYearId) || (s.payment && s.payment.facultyYearId !== s.facultyYearId))
    .map((s) => `subscription ${s.id}: code or payment of another faculty year`);
  const codes = await prisma.approvalCode.findMany({ select: { code: true, facultyYear: { select: { faculty: { select: { code: true } } } } } });
  for (const c of codes) {
    const parts = c.code.split("-");
    if (parts.length === 4 && parts[1] !== c.facultyYear.faculty.code) errors.push(`code ${c.code} is not ${c.facultyYear.faculty.code}'s`);
  }
  return errors;
}

async function uniqueExamKeys() {
  const exams = await prisma.exam.findMany({ select: { moduleId: true, kind: true, examYear: true, period: true } });
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const e of exams) {
    const key = `${e.moduleId}|${e.kind}|${e.examYear}|${e.period}`;
    if (seen.has(key)) errors.push(`repeated exam ${key}`);
    seen.add(key);
  }
  return errors;
}

async function sessionQuestionsOfOwnYear() {
  const rows = await prisma.sessionQuestion.findMany({
    select: {
      sessionId: true,
      session: { select: { facultyYearId: true } },
      question: { select: { id: true, exam: { select: { module: { select: { facultyYearId: true } } } } } },
    },
  });
  return rows
    .filter((r) => r.question.exam.module.facultyYearId !== r.session.facultyYearId)
    .map((r) => `session ${r.sessionId}: question ${r.question.id} of another faculty year`);
}

async function demoWeakCourses() {
  const stats = await prisma.userCourseStat.findMany({
    where: { user: { email: "demo@tachyqcm.test" }, answeredCount: { gte: 10 } },
    select: { answeredCount: true, correctCount: true, course: { select: { name: true } } },
  });
  const weak = stats.filter((s) => s.correctCount / s.answeredCount < 0.5);
  console.log(`  demo@ weak courses: ${weak.map((s) => `${s.course.name} ${s.correctCount}/${s.answeredCount}`).join(", ") || "none"}`);
  return weak.length >= 3 ? [] : [`only ${weak.length} weak course(s) with ≥ 10 answers`];
}

/** The demo seed must refuse to run, and write nothing, in these environments. */
async function productionGuard() {
  const before = await prisma.user.count();
  const run = (env: Record<string, string>) =>
    spawnSync(process.execPath, ["--import", "tsx", "prisma/seed-demo.ts"], { env: { ...process.env, ...env }, encoding: "utf8" });
  const cases = { "NODE_ENV=production": { NODE_ENV: "production" }, "ALLOWED_SEED_HOSTS empty": { ALLOWED_SEED_HOSTS: "" } };

  const problems = Object.entries(cases).flatMap(([label, env]) => {
    const result = run(env);
    return result.status === 1 ? [] : [`${label}: exit code ${result.status}`];
  });
  const after = await prisma.user.count();
  return before === after ? problems : [...problems, "the database changed"];
}

async function main() {
  await check("Option sets are valid (QCS = 1, QCM ≥ 2, QROC = 0 options + answer)", optionSets);
  await check("Subscriptions match their source", subscriptionSources);
  await check("isCorrect matches the correct options", gradingMatches);
  await check("Session counters match their questions", sessionCounters);
  await check("UserCourseStat equals the counts from answers", courseStats);
  await check("No draft question in a session", noDraftInSessions);
  await check("Each question's course is in its exam's module", courseMatchesExamModule);
  await check("Codes and payments on their subscription's faculty year, codes with their faculty code", facultyYearLinks);
  await check("No repeated (module, kind, year, period)", uniqueExamKeys);
  await check("Session questions come from the session's faculty year", sessionQuestionsOfOwnYear);
  await check("demo@ has ≥ 3 weak courses with ≥ 10 answers", demoWeakCourses);
  await check("Demo seed refuses production / unlisted hosts", productionGuard);

  console.log(failures === 0 ? "\nAll seed checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().finally(() => prisma.$disconnect());
