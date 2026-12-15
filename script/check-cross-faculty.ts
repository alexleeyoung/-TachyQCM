// Visiting other faculties (cross-faculty parts 1 and 2) checks: npm run cross-faculty:check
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
import { authorLevels, authorTagOf, listComments } from "@/server/comments";
import { getShellData } from "@/server/dashboard";
import { submitPaymentProof } from "@/server/payment-proofs";
import { loadOwnedSession } from "@/server/player";
import { canSeeProfiles } from "@/server/profiles";
import { createExamSession, createQcmSession, previewQcmSession } from "@/server/sessions";
import { loadYearModules } from "@/server/structure";
import { getSubscriptionPageData } from "@/server/subscriptions";
import { getHomeFaculties, getVisitableFaculties } from "@/server/visits";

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

  await checkScreens({ alger: alger.id, oran: oran.id }, { student: student.id, alg3a: alg3a.id, ora3a: ora3a.id });
}

/** Part 2: what the student screens read (visitable list, shell, offers, comment tag). */
async function checkScreens(faculties: { alger: string; oran: string }, ids: { student: string; alg3a: string; ora3a: string }) {
  console.log("8. Student screens (part 2)");
  const visitor = await getVisitableFaculties(ids.student);
  // Other visible faculties with an open 3A (added by hand on the dev branch) are visits too
  const oranEntry = visitor.find((v) => v.faculty.id === faculties.oran);
  expect(
    "visitor: Alger first (principal, direct 3A), Oran and every other faculty by visit via Alger",
    visitor[0]?.faculty.id === faculties.alger &&
      visitor[0].isPrincipal &&
      visitor[0].levels.every((l) => l.via === "direct") &&
      visitor.slice(1).every((v) => !v.isHome && v.levels.every((l) => l.via === "visit" && l.fromFacultySlug === "alger" && l.slug === "3a")) &&
      oranEntry?.levels.length === 1,
    JSON.stringify(visitor.map((v) => [v.faculty.slug, v.levels.map((l) => `${l.slug}:${l.via}`)])),
  );

  // First subscription in Oran, then Alger 4A: Oran is the principal faculty and comes first
  const alg4a = await yearOf("alger", "4a");
  if (alg4a?.isActive) {
    const second = await tempStudent("oran-first");
    await subscribe(second.id, ids.ora3a);
    await subscribe(second.id, alg4a.id);
    await prisma.subscription.updateMany({ where: { userId: second.id, facultyYearId: ids.ora3a }, data: { createdAt: new Date(Date.now() - 30 * DAY) } });
    const list = await getVisitableFaculties(second.id);
    expect(
      "Oran-first student: Oran principal first, Alger with 3A by visit and 4A direct",
      list[0]?.faculty.id === faculties.oran &&
        list[0].isPrincipal &&
        list[1]?.faculty.id === faculties.alger &&
        list[1].levels.some((l) => l.facultyYearId === ids.alg3a && l.via === "visit") &&
        list[1].levels.some((l) => l.facultyYearId === alg4a.id && l.via === "direct"),
      JSON.stringify(list.map((v) => [v.faculty.slug, v.isPrincipal, v.levels.map((l) => `${l.slug}:${l.via}`)])),
    );
  } else console.log("  – Alger 4A not open: Oran-first student skipped");

  const nobody = await tempStudent("none");
  expect("student without subscription: nothing to visit", (await getVisitableFaculties(nobody.id)).length === 0);

  const shell = await getShellData(ids.student, faculties.oran, loadYearModules);
  expect(
    "shell of Oran: 3A visited via Alger, renewal at Alger",
    !!shell &&
      shell.years.some((y) => y.id === ids.ora3a && y.visitFrom === "Alger") &&
      shell.subscriptions.some((x) => x.facultyYearId === ids.ora3a && x.via === "visit" && x.fromFacultySlug === "alger" && x.fromLevelSlug === "3a"),
    JSON.stringify(shell?.subscriptions),
  );

  const page = await getSubscriptionPageData(ids.student, faculties.oran, new Date(), visitor);
  const offer = page.years.find((y) => y.id === ids.ora3a);
  expect("Oran subscription page: 3A « Inclus » via Alger", offer?.includedBy?.facultySlug === "alger" && offer.includedBy.facultyName === "Alger");
  expect("Alger subscription page: no « Inclus » offer", (await getSubscriptionPageData(ids.student, faculties.alger, new Date(), visitor)).years.every((y) => y.includedBy === null));

  const [levelsOran, levelsAlger, homes] = await Promise.all([
    authorLevels([ids.student], faculties.oran, new Date()),
    authorLevels([ids.student], faculties.alger, new Date()),
    getHomeFaculties([ids.student]),
  ]);
  const inOran = authorTagOf(ids.student, false, levelsOran, homes, faculties.oran);
  const inAlger = authorTagOf(ids.student, false, levelsAlger, homes, faculties.alger);
  expect("comment tag in Oran: « Visiteur · Alger »", inOran.level === null && inOran.visitor === "Alger", JSON.stringify(inOran));
  expect("comment tag in Alger: « 3A »", inAlger.level === "3A" && inAlger.visitor === null, JSON.stringify(inAlger));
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
