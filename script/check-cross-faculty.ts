// Visiting other faculties (cross-faculty part 1) checks: npm run cross-faculty:check
//
// Calls the real services against the seeded dev branch (dev branch only). Temporary students:
// one subscribed to Alger 3A (visits Oran 3A), one to Alger Résidanat. Sessions, answers,
// subscriptions and the audit rows made here are deleted at the end (with the accounts).
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { canEnterFaculty, getAccessibleFacultyYearIds, getFacultyAccess } from "@/server/access";
import { endSubscription } from "@/server/admin/users";
import { submitAnswer } from "@/server/answers";
import { listComments } from "@/server/comments";
import { submitPaymentProof } from "@/server/payment-proofs";
import { loadOwnedSession } from "@/server/player";
import { canSeeProfiles } from "@/server/profiles";
import { createExamSession, createQcmSession, previewQcmSession } from "@/server/sessions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();
process.env.COMMENTS_ACCESS = "all"; // comment access is checked, not the beta flag

const PREFIX = "check-cross-faculty";
const DAY = 86_400_000;
let failures = 0;
const subscriptionIds: string[] = [];

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempStudent(name: string) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date() },
    select: { id: true, role: true },
  });
}

async function subscribe(userId: string, facultyYearId: string) {
  const now = Date.now();
  const sub = await prisma.subscription.create({
    data: { userId, facultyYearId, source: "ADMIN_GRANT", startsAt: new Date(now - DAY), expiresAt: new Date(now + 200 * DAY) },
    select: { id: true, expiresAt: true },
  });
  subscriptionIds.push(sub.id);
  return sub;
}

async function yearOf(facultySlug: string, levelSlug: string) {
  return prisma.facultyYear.findFirst({
    where: { faculty: { slug: facultySlug }, studyYear: { slug: levelSlug } },
    select: { id: true, isActive: true },
  });
}

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { startsWith: `${PREFIX}-` } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return;
  const subs = await prisma.subscription.findMany({ where: { userId: { in: ids } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { entityType: "subscription", entityId: { in: [...subs.map((s) => s.id), ...subscriptionIds] } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } }); // sessions, answers, stats, subscriptions cascade
}

async function main() {
  const [alger, oran, hidden] = await Promise.all([
    prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true, isActive: true } }),
    prisma.faculty.findUniqueOrThrow({ where: { slug: "oran" }, select: { id: true, isActive: true } }),
    prisma.faculty.findFirst({ where: { isActive: false }, select: { id: true, isActive: true } }),
  ]);
  const alg3a = await yearOf("alger", "3a");
  const ora3a = await yearOf("oran", "3a");
  if (!alg3a || !ora3a?.isActive) throw new Error("Seed: Alger 3A and an open Oran 3A are needed (npm run seed:demo)");

  console.log("1. Alger 3A opens Oran 3A only");
  const student = await tempStudent("visitor");
  const sub = await subscribe(student.id, alg3a.id);
  const inOran = await getFacultyAccess(student.id, oran.id);
  expect("Oran 3A open by visit, from Alger 3A", inOran.length === 1 && inOran[0].id === ora3a.id && inOran[0].via === "visit" && inOran[0].fromFacultyYearIds[0] === alg3a.id, JSON.stringify(inOran));
  const oranOthers = await prisma.facultyYear.findMany({ where: { facultyId: oran.id, id: { not: ora3a.id } }, select: { id: true, isActive: true } });
  expect("Oran's other levels closed (hidden ones too)", oranOthers.every((y) => !inOran.some((a) => a.id === y.id)));
  if (hidden) {
    expect("hidden faculty: no visit", (await getAccessibleFacultyYearIds(student.id, hidden.id)).length === 0);
    expect("hidden faculty: can't enter", !(await canEnterFaculty(student, hidden)));
  } else console.log("  – no hidden faculty in the seed: skipped");

  console.log("2. Sessions in Oran 3A");
  const question = await prisma.question.findFirst({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: null, questionType: { not: "QROC" }, exam: { module: { facultyYearId: ora3a.id } } },
    select: { id: true, courseId: true, examId: true, options: { select: { label: true, isCorrect: true } } },
  });
  if (!question) throw new Error("Seed: Oran 3A needs a published standalone QCM / QCS question");
  const qcm = await createQcmSession(student.id, {
    filters: { yearId: ora3a.id, ...EMPTY_FILTERS, courseIds: [question.courseId] },
    name: "Check – visite",
    limit: null,
    timing: "PRACTICE",
    timeLimitMinutes: null,
    shuffle: false,
  });
  expect("QCM session created in Oran 3A", qcm.ok, qcm.ok ? "" : qcm.reason);
  const exam = await createExamSession(student.id, { yearId: ora3a.id, examIds: [question.examId], name: "", timing: "PRACTICE", timeLimitMinutes: null });
  expect("exam session created in Oran 3A", exam.ok, exam.ok ? "" : exam.reason);
  const otherOranCourse = await prisma.course.findFirst({ where: { module: { facultyYear: { facultyId: oran.id, id: { not: ora3a.id } } } }, select: { id: true, module: { select: { facultyYearId: true } } } });
  if (otherOranCourse) {
    const refused = await previewQcmSession(student.id, { yearId: otherOranCourse.module.facultyYearId, ...EMPTY_FILTERS, courseIds: [otherOranCourse.id] });
    expect("another Oran level refused", !refused.ok && refused.reason === "year");
  }

  console.log("3. Answering in Oran");
  if (!exam.ok) throw new Error("exam session needed for the next steps");
  const sessionId = exam.sessionId;
  const right = question.options.filter((o) => o.isCorrect).map((o) => o.label);
  const answer = await submitAnswer(student.id, { sessionId, questionId: question.id, selected: right, eliminated: [], confidence: null, timeSpentSec: 20 });
  expect("answer graded", answer.ok && answer.correction.isCorrect === true);
  const stat = await prisma.userCourseStat.findUnique({ where: { userId_courseId: { userId: student.id, courseId: question.courseId } }, select: { answeredCount: true, correctCount: true } });
  expect("stat on the Oran course", stat?.answeredCount === 1 && stat.correctCount === 1, JSON.stringify(stat));
  const counters = await prisma.studySession.findUniqueOrThrow({ where: { id: sessionId }, select: { correctCount: true } });
  expect("session correct count", counters.correctCount === 1);

  console.log("4. Comments and profiles open in Oran");
  const comments = await listComments(student.id, { sessionId, questionId: question.id, sort: "top", cursor: null });
  expect("comments open after the correction", comments.ok, comments.ok ? "" : comments.reason);
  expect("profiles open in Oran", await canSeeProfiles(student, oran.id));
  expect("profiles open in Alger", await canSeeProfiles(student, alger.id));

  console.log("5. Receipt for a level open by visit");
  const proof = await submitPaymentProof(student.id, { facultyYearId: ora3a.id, note: null, paidOn: null }, new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "recu.jpg", { type: "image/jpeg" }));
  if (!proof.ok && proof.reason === "unavailable") console.log("  – receipt storage not configured: skipped");
  else expect("Oran 3A receipt refused (included)", !proof.ok && proof.reason === "included", JSON.stringify(proof));

  console.log("6. The visit ends and comes back with the subscription");
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true } });
  await endSubscription(admin.id, { subscriptionId: sub.id, endAt: "now", reason: "check cross-faculty", expectedExpiresAt: sub.expiresAt.toISOString() });
  const lockedNow = await loadOwnedSession(student.id, sessionId);
  expect("Oran session locked once Alger 3A ends", lockedNow?.locked === true);
  expect("its answers kept", (await prisma.sessionQuestion.count({ where: { sessionId, answeredAt: { not: null } } })) === 1);
  const blocked = await submitAnswer(student.id, { sessionId, questionId: question.id, selected: right, eliminated: [], confidence: null, timeSpentSec: 1 });
  expect("answering refused while locked", !blocked.ok);
  await subscribe(student.id, alg3a.id);
  expect("renewal unlocks it", (await loadOwnedSession(student.id, sessionId))?.locked === false);

  console.log("7. Résidanat: same level elsewhere, bonus stays home");
  const algRes = await yearOf("alger", "residanat");
  const oraRes = await yearOf("oran", "residanat");
  if (algRes && oraRes?.isActive) {
    const res = await tempStudent("residanat");
    await subscribe(res.id, algRes.id);
    const resOran = await getAccessibleFacultyYearIds(res.id, oran.id);
    expect("Oran Résidanat open, Oran 3A closed", resOran.includes(oraRes.id) && !resOran.includes(ora3a.id), JSON.stringify(resOran));
    expect("Alger 3A open at home (F3 bonus)", (await getAccessibleFacultyYearIds(res.id, alger.id)).includes(alg3a.id));
  } else console.log("  – Résidanat not open in both faculties: skipped");
}

cleanup()
  .then(main)
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await cleanup().catch((e) => console.error("cleanup failed:", e));
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll cross-faculty checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
