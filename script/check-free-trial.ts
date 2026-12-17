// Free trial checks (parts 1–3): npm run free-trial:check
//
// Calls the real services against the seeded dev branch (dev branch only). Temporary students
// start trials, sessions and answers; everything (with the audit rows and the temporary code)
// is deleted at the end. Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { randomInt } from "node:crypto";

import { generateCode } from "@/lib/admin/codes";
import { TRIAL_END_NOW_ONLY, usersStateFromParams } from "@/lib/admin/users";
import { prisma } from "@/lib/prisma";
import { deleteReceipt } from "@/lib/r2";
import { EMPTY_FILTERS } from "@/lib/sessions/filters";
import { formatCode } from "@/lib/subscriptions/codes";
import { trialDays } from "@/lib/subscriptions/trial";
import { getFacultyAccess } from "@/server/access";
import { getFacultyCards } from "@/server/admin/faculties";
import { loadBusinessStats } from "@/server/admin/stats";
import { previewTransfer, TRIAL_NOT_TRANSFERABLE } from "@/server/admin/subscriptions";
import { endSubscription, getUserDetail, getUsersSummary, listUsersAdmin } from "@/server/admin/users";
import { submitAnswer } from "@/server/answers";
import { redeemCode } from "@/server/codes";
import { submitPaymentProof } from "@/server/payment-proofs";
import { getShellData } from "@/server/dashboard";
import { getPlayerData, loadOwnedSession } from "@/server/player";
import { getExamHistory } from "@/server/session-history";
import { createExamSession, createQcmSession } from "@/server/sessions";
import { getSubscriptionPageData } from "@/server/subscriptions";
import { getTrialState, getTrialView, startTrial, trialOnlyYearIds } from "@/server/trial";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-free-trial";
const DAYS = 3;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let failures = 0;
const codeIds: string[] = [];

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempStudent(name: string, verified = true) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: verified ? new Date() : null },
    select: { id: true },
  });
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
  if (ids.length > 0) {
    const subs = await prisma.subscription.findMany({ where: { userId: { in: ids } }, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { entityType: "subscription", entityId: { in: subs.map((s) => s.id) } }] } });
    await prisma.subscription.deleteMany({ where: { userId: { in: ids } } }); // before the code (Restrict)
    await prisma.user.deleteMany({ where: { id: { in: ids } } }); // sessions, answers, stats cascade
  }
  await prisma.approvalCode.deleteMany({ where: { OR: [{ id: { in: codeIds } }, { batchLabel: `${PREFIX}` }] } });
}

/** What the admin numbers show: subscribers only, never answers (a trial student may answer). */
async function adminNumbers(now: Date) {
  const [stats, cards, summary] = await Promise.all([loadBusinessStats("30d", null, now), getFacultyCards(now), getUsersSummary(now)]);
  return JSON.stringify({
    active: stats.kpis.activeSubscribers,
    fresh: stats.kpis.newSubscribers,
    bars: stats.bars,
    expirations: stats.expirations,
    cards: cards.cards.map((c) => c.activeSubscribers),
    subscribers: summary.subscribers,
  });
}

async function main() {
  const days = trialDays({ FREE_TRIAL_DAYS: String(DAYS) });
  const [alger, oran] = await Promise.all([
    prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true, code: true } }),
    prisma.faculty.findUniqueOrThrow({ where: { slug: "oran" }, select: { id: true } }),
  ]);
  const [alg3a, alg4a, ora3a] = await Promise.all([yearOf("alger", "3a"), yearOf("alger", "4a"), yearOf("oran", "3a")]);
  if (!alg3a?.isActive || !ora3a?.isActive) throw new Error("Seed: open Alger 3A and Oran 3A are needed (npm run seed:demo)");

  const baseline = await adminNumbers(new Date());

  console.log("1. Start a 3A Alger trial");
  const unverified = await tempStudent("unverified", false);
  const refusedUnverified = await startTrial(unverified.id, alger.id, alg3a.id, new Date(), days);
  expect("unverified student refused", !refusedUnverified.ok && refusedUnverified.code === "unverified");
  expect("unverified student: state off", (await getTrialState(unverified.id, new Date(), days)).kind === "off");

  const student = await tempStudent("trial");
  expect("new student eligible", (await getTrialState(student.id, new Date(), days)).kind === "eligible");
  // Part 2: the welcome popup's offers are this faculty's levels on sale
  const welcome = await getTrialView(student.id, alger.id, true, new Date(), days);
  const algerOnSale = await prisma.facultyYear.count({
    where: { facultyId: alger.id, isActive: true, faculty: { isActive: true }, studyYear: { unlocksAllYears: false } },
  });
  expect(
    "view: welcome with Alger's levels on sale, 3A also open elsewhere",
    welcome?.kind === "welcome" && welcome.offers.length === algerOnSale && welcome.offers.some((o) => o.facultyYearId === alg3a.id && o.openElsewhere),
    JSON.stringify(welcome),
  );
  expect("view: none while unverified", (await getTrialView(student.id, alger.id, false, new Date(), days)) === null);
  const started = new Date();
  const result = await startTrial(student.id, alger.id, alg3a.id, started, days);
  expect("trial started", result.ok && result.facultySlug === "alger" && result.levelSlug === "3a", JSON.stringify(result));
  const rows = await prisma.subscription.findMany({ where: { userId: student.id }, select: { id: true, source: true, startsAt: true, expiresAt: true, facultyYearId: true } });
  const trial = rows[0];
  expect("one TRIAL row", rows.length === 1 && trial.source === "TRIAL" && trial.facultyYearId === alg3a.id);
  expect("exactly 72 h from the click", trial.startsAt.getTime() === started.getTime() && trial.expiresAt.getTime() - started.getTime() === 72 * HOUR);
  const audit = await prisma.auditLog.findFirst({ where: { entityType: "subscription", entityId: trial.id }, select: { action: true, facultyId: true, actorId: true } });
  expect("audit row with the faculty", audit?.action === "CREATE" && audit.facultyId === alger.id && audit.actorId === student.id);
  const running = await getTrialState(student.id, new Date(), days);
  expect("state running", running.kind === "running" && running.subscriptionId === trial.id);
  const runningView = await getTrialView(student.id, oran.id, true, new Date(), days);
  expect(
    "view from Oran: running Alger trial, its labels and no paid period after",
    runningView?.kind === "running" &&
      runningView.subscriptionId === trial.id &&
      runningView.levelLabel.endsWith("· Alger") &&
      runningView.facultySlug === "alger" &&
      runningView.levelSlug === "3a" &&
      !runningView.paidNext,
    JSON.stringify(runningView),
  );
  expect("result carries the subscription id", result.ok && result.subscriptionId === trial.id);
  const trialPage = await getSubscriptionPageData(student.id, alger.id, new Date());
  expect(
    "subscription page: trial row, 3A offer kept as Acheter during the trial",
    trialPage.subscriptions.some((r) => r.facultyYearId === alg3a.id && r.trial) && trialPage.years.find((y) => y.id === alg3a.id)?.duringTrial === true,
  );

  console.log("2. One trial per account");
  const again = await startTrial(student.id, oran.id, ora3a.id, new Date(), days);
  expect("second trial (other faculty) refused already-used", !again.ok && again.code === "already-used");
  const duplicate = await prisma.subscription
    .create({ data: { userId: student.id, facultyYearId: ora3a.id, source: "TRIAL", startsAt: new Date(), expiresAt: new Date(Date.now() + DAY) } })
    .then(() => false)
    .catch(() => true);
  expect("second TRIAL row refused by the index", duplicate);
  const code = await prisma.approvalCode.create({
    data: { code: formatCode(alger.code, generateCode(randomInt)), facultyYearId: alg3a.id, validUntil: new Date(Date.now() + 30 * DAY), batchLabel: PREFIX },
    select: { id: true, code: true },
  });
  codeIds.push(code.id);
  const other = await tempStudent("check");
  const badCheck = await prisma.subscription
    .create({ data: { userId: other.id, facultyYearId: alg3a.id, source: "TRIAL", approvalCodeId: code.id, startsAt: new Date(), expiresAt: new Date(Date.now() + DAY) } })
    .then(() => false)
    .catch(() => true);
  expect("TRIAL row with a code refused by the CHECK", badCheck);

  console.log("3. A student who already had a subscription");
  const former = await tempStudent("former");
  await prisma.subscription.create({
    data: {
      userId: former.id,
      facultyYearId: alg3a.id,
      source: "ADMIN_GRANT",
      createdAt: new Date(Date.now() - 400 * DAY), // out of the "Nouveaux abonnés" windows
      startsAt: new Date(Date.now() - 400 * DAY),
      expiresAt: new Date(Date.now() - 35 * DAY),
    },
  });
  const refusedFormer = await startTrial(former.id, alger.id, alg3a.id, new Date(), days);
  expect("refused has-subscription", !refusedFormer.ok && refusedFormer.code === "has-subscription");

  console.log("4. Access, sessions and answers");
  const inAlger = await getFacultyAccess(student.id, alger.id);
  expect("Alger 3A open (direct)", inAlger.some((a) => a.id === alg3a.id && a.via === "direct"));
  if (alg4a) expect("Alger 4A closed", !inAlger.some((a) => a.id === alg4a.id));
  const inOran = await getFacultyAccess(student.id, oran.id);
  expect("Oran 3A open (visit)", inOran.some((a) => a.id === ora3a.id && a.via === "visit"));

  const sessions: string[] = [];
  let answered: { sessionId: string; questionId: string } | null = null;
  for (const yearId of [alg3a.id, ora3a.id]) {
    const question = await prisma.question.findFirst({
      where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: null, questionType: { not: "QROC" }, exam: { module: { facultyYearId: yearId } } },
      select: { id: true, courseId: true, examId: true, options: { select: { label: true, isCorrect: true } } },
    });
    if (!question) throw new Error("Seed: a published standalone QCM / QCS question is needed in Alger 3A and Oran 3A");
    const qcm = await createQcmSession(student.id, {
      filters: { yearId, ...EMPTY_FILTERS, courseIds: [question.courseId] },
      name: "Check – essai",
      limit: null,
      timing: "PRACTICE",
      timeLimitMinutes: null,
      shuffle: false,
    });
    const exam = await createExamSession(student.id, { yearId, examIds: [question.examId], name: "", timing: "PRACTICE", timeLimitMinutes: null });
    expect(`QCM and exam sessions created (${yearId === alg3a.id ? "Alger" : "Oran"} 3A)`, qcm.ok && exam.ok);
    if (exam.ok) {
      sessions.push(exam.sessionId);
      if (!answered) {
        const right = question.options.filter((o) => o.isCorrect).map((o) => o.label);
        const answer = await submitAnswer(student.id, { sessionId: exam.sessionId, questionId: question.id, selected: right, eliminated: [], confidence: null, timeSpentSec: 15 });
        expect("answer graded", answer.ok && answer.correction.isCorrect === true);
        answered = { sessionId: exam.sessionId, questionId: question.id };
      }
    }
  }

  console.log("5. Admin numbers leave trials out");
  expect("subscribers, new subscribers, bars, expirations, cards and users summary unchanged", (await adminNumbers(new Date())) === baseline);

  console.log("6. Receipt and transfer during the trial");
  const proof = await submitPaymentProof(student.id, { facultyYearId: alg3a.id, note: null, paidOn: null }, new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "recu.jpg", { type: "image/jpeg" }));
  if (!proof.ok && proof.reason === "unavailable") console.log("  – receipt storage not configured: skipped");
  else expect("receipt for the trial's own level not refused as included", proof.ok || proof.reason !== "included", JSON.stringify(proof));
  const proofs = await prisma.paymentProof.findMany({ where: { userId: student.id }, select: { imageKey: true } });
  for (const p of proofs) if (p.imageKey) await deleteReceipt(p.imageKey);
  await prisma.paymentProof.deleteMany({ where: { userId: student.id } });
  const transfer = await previewTransfer(trial.id, oran.id)
    .then(() => "accepted")
    .catch((e: Error) => e.message);
  expect("transfer of the trial refused", transfer === TRIAL_NOT_TRANSFERABLE, transfer);

  console.log("7. The trial ends");
  await prisma.subscription.update({ where: { id: trial.id }, data: { startsAt: new Date(Date.now() - 5 * DAY), expiresAt: new Date(Date.now() - 2 * DAY) } });
  const ended = await getTrialState(student.id, new Date(), days);
  expect("state ended", ended.kind === "ended" && ended.subscriptionId === trial.id);
  expect("state none 8 days after the end", (await getTrialState(student.id, new Date(Date.now() + 6 * DAY), days)).kind === "none");
  for (const id of sessions) expect("session locked", (await loadOwnedSession(student.id, id))?.locked === true);
  const endedView = await getTrialView(student.id, alger.id, true, new Date(), days);
  expect("view: ended", endedView?.kind === "ended" && endedView.subscriptionId === trial.id);
  const trialYears = await trialOnlyYearIds(student.id, [alg3a.id, ora3a.id]);
  expect("Alger 3A is a trial-only year (lock says Activer), Oran 3A not", trialYears.has(alg3a.id) && !trialYears.has(ora3a.id));
  const algerSession = sessions[0];
  const lockedLoad = await getPlayerData(student.id, "alger", algerSession, null);
  expect("player lock screen from the trial", lockedLoad.status === "locked" && lockedLoad.fromTrial, JSON.stringify(lockedLoad));
  const history = await getExamHistory(student.id, alger.id, null, [], {});
  expect("history card from the trial", history.page.sessions.some((s) => s.id === algerSession && s.locked && s.fromTrial));
  if (answered) expect("answers kept", (await prisma.sessionQuestion.count({ where: { sessionId: answered.sessionId, answeredAt: { not: null } } })) === 1);

  console.log("8. Buying during the trial starts at its end");
  const buyer = await tempStudent("buyer");
  const buyerTrial = await startTrial(buyer.id, alger.id, alg3a.id, new Date(), days);
  expect("buyer's trial started", buyerTrial.ok);
  const redeemed = await redeemCode(buyer.id, code.code);
  expect("code redeemed", redeemed.ok, JSON.stringify(redeemed));
  const buyerRows = await prisma.subscription.findMany({ where: { userId: buyer.id }, orderBy: { startsAt: "asc" }, select: { source: true, startsAt: true, expiresAt: true } });
  expect(
    "paid period starts at the trial's end",
    buyerRows.length === 2 && buyerRows[0].source === "TRIAL" && buyerRows[1].source === "CODE" && buyerRows[1].startsAt.getTime() === buyerRows[0].expiresAt.getTime(),
  );
  expect("state none once paid (after the trial)", (await getTrialState(buyer.id, new Date(Date.now() + 4 * DAY), days)).kind === "none");
  const buyerView = await getTrialView(buyer.id, alger.id, true, new Date(), days);
  expect("view during the trial: paid period next (no popup)", buyerView?.kind === "running" && buyerView.paidNext);
  expect("a paid year is never trial-only", !(await trialOnlyYearIds(buyer.id, [alg3a.id])).has(alg3a.id));
  const buyerShell = await getShellData(buyer.id, alger.id);
  expect("shell data carries the trial view", buyerShell?.trial?.kind === "running");
  const page = await getSubscriptionPageData(buyer.id, alger.id, new Date());
  const offer3a = page.years.find((y) => y.id === alg3a.id);
  expect("renewed trial: offer says Renouveler, not during trial", offer3a?.duringTrial === false && page.subscriptions.some((r) => r.trial));

  console.log("9. No Résidanat trial (1st to 6th year only)");
  const algRes = await yearOf("alger", "residanat");
  if (algRes?.isActive) {
    const res = await tempStudent("residanat");
    const resTrial = await startTrial(res.id, alger.id, algRes.id, new Date(), days);
    expect("Résidanat trial refused as not on sale", !resTrial.ok && resTrial.code === "not-on-sale", JSON.stringify(resTrial));
    expect("Résidanat not in the welcome offers", !welcome || welcome.kind !== "welcome" || !welcome.offers.some((o) => o.facultyYearId === algRes.id));
    expect("nothing created", (await prisma.subscription.count({ where: { userId: res.id } })) === 0);
  } else console.log("  – Alger Résidanat not open: skipped");

  console.log("10. Not on sale, staff and feature off");
  const fresh = await tempStudent("fresh");
  const wrongFaculty = await startTrial(fresh.id, alger.id, ora3a.id, new Date(), days);
  expect("year of another faculty refused not-on-sale", !wrongFaculty.ok && wrongFaculty.code === "not-on-sale");
  const hiddenYear = await prisma.facultyYear.findFirst({
    where: { OR: [{ isActive: false }, { faculty: { isActive: false } }] },
    select: { id: true, facultyId: true },
  });
  if (hiddenYear) {
    const hidden = await startTrial(fresh.id, hiddenYear.facultyId, hiddenYear.id, new Date(), days);
    expect("hidden year or faculty refused not-on-sale", !hidden.ok && hidden.code === "not-on-sale");
  } else console.log("  – no hidden year or faculty in the seed: skipped");
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true } });
  const staff = await startTrial(admin.id, alger.id, alg3a.id, new Date(), days);
  expect("staff refused not-student", !staff.ok && staff.code === "not-student");
  expect("staff: state off", (await getTrialState(admin.id, new Date(), days)).kind === "off");
  expect("staff: no trial in the shell", (await getShellData(admin.id, alger.id))?.trial === null);
  const off = await startTrial(fresh.id, alger.id, alg3a.id, new Date(), 0);
  expect("FREE_TRIAL_DAYS=0: refused off", !off.ok && off.code === "off");
  expect("FREE_TRIAL_DAYS=0: state off", (await getTrialState(fresh.id, new Date(), trialDays({ FREE_TRIAL_DAYS: "0" }))).kind === "off");
  expect("fresh student has no subscription", (await prisma.subscription.count({ where: { userId: fresh.id } })) === 0);

  console.log("11. Admin: users list, user page and Terminer l'essai (part 3)");
  const runner = await tempStudent("runner");
  const runnerTrial = await startTrial(runner.id, alger.id, alg3a.id, new Date(), days);
  if (!runnerTrial.ok) throw new Error("runner's trial did not start");
  const listed = async (email: string, status: string) =>
    (await listUsersAdmin(usersStateFromParams({ q: email, status }), new Date())).rows.find((r) => r.email === email) ?? null;
  const runnerEmail = `${PREFIX}-runner@tachyqcm.test`;
  const runnerRow = await listed(runnerEmail, "trial");
  expect(
    "list: En essai with the filter, chip « · essai » and its end",
    runnerRow?.status === "trial" && runnerRow.years.some((y) => y.label.endsWith("· essai") && y.trialEndsAt !== null),
    JSON.stringify(runnerRow),
  );
  expect("list: not under Abonné", (await listed(runnerEmail, "subscribed")) === null);
  const buyerRow = await listed(`${PREFIX}-buyer@tachyqcm.test`, "subscribed");
  expect("list: a buyer during the trial reads En essai until the paid year starts", buyerRow === null && (await listed(`${PREFIX}-buyer@tachyqcm.test`, "trial")) !== null);
  expect("list: the ended trial of section 7 reads Essai terminé", (await listed(`${PREFIX}-trial@tachyqcm.test`, "trialEnded"))?.status === "trialEnded");

  const directCounts = async (at: Date) => {
    const running = await prisma.subscription.findMany({ where: { startsAt: { lte: at }, expiresAt: { gt: at } }, select: { userId: true, source: true } });
    const paid = new Set(running.filter((s) => s.source !== "TRIAL").map((s) => s.userId));
    const all = new Set(running.map((s) => s.userId));
    return { subscribers: paid.size, trials: [...all].filter((id) => !paid.has(id)).length };
  };
  const summaryNow = new Date();
  const [summary, direct] = await Promise.all([getUsersSummary(summaryNow), directCounts(summaryNow)]);
  expect("summary: abonnés and en essai match a direct count", summary.subscribers === direct.subscribers && summary.trials === direct.trials, JSON.stringify({ summary, direct }));

  const runnerPage = await getUserDetail(admin.id, runner.id);
  const runnerPeriod = runnerPage?.subscriptions.flatMap((g) => g.periods).find((p) => p.id === runnerTrial.subscriptionId);
  expect("user page: Essai gratuit period, trial used date", runnerPeriod?.origin.kind === "trial" && runnerPage?.trialUsedAt !== null);
  expect("user page: the trial is not offered for transfer", runnerPage?.transfer.student?.subscriptions.length === 0);
  const buyerPage = await getUserDetail(admin.id, buyer.id);
  const buyerPeriods = buyerPage?.subscriptions.flatMap((g) => g.periods) ?? [];
  expect("user page: the code bought during the trial reads Après l'essai", buyerPeriods.some((p) => p.origin.kind === "code" && p.afterTrial) && buyerPeriods.some((p) => p.origin.kind === "trial" && !p.afterTrial));

  const later = await endSubscription(admin.id, { subscriptionId: runnerTrial.subscriptionId, endAt: new Date(Date.now() + DAY), reason: "Check", expectedExpiresAt: runnerTrial.expiresAt.toISOString() })
    .then(() => "accepted")
    .catch((e: Error) => e.message);
  expect("Terminer l'essai: a later day refused", later === TRIAL_END_NOW_ONLY, later);
  await endSubscription(admin.id, { subscriptionId: runnerTrial.subscriptionId, endAt: "now", reason: "Mauvaise année", expectedExpiresAt: runnerTrial.expiresAt.toISOString() });
  const endedRow = await prisma.subscription.findUniqueOrThrow({ where: { id: runnerTrial.subscriptionId }, select: { expiresAt: true } });
  expect("Terminer l'essai: ends now", endedRow.expiresAt.getTime() <= Date.now());
  const endAudit = await prisma.auditLog.findFirst({ where: { entityType: "subscription", entityId: runnerTrial.subscriptionId, action: "UPDATE" }, select: { actorId: true, facultyId: true, after: true } });
  const endAfter = (endAudit?.after ?? {}) as Record<string, unknown>;
  expect(
    "Terminer l'essai: audited with the source and the reason",
    endAudit?.actorId === admin.id && endAudit.facultyId === alger.id && endAfter.ended === true && endAfter.source === "TRIAL" && endAfter.reason === "Mauvaise année",
  );
  expect("Terminer l'essai: the student's trial state is ended", (await getTrialState(runner.id, new Date(), days)).kind === "ended");
  expect("Terminer l'essai: the list reads Essai terminé", (await listed(runnerEmail, "trialEnded"))?.status === "trialEnded");
  const again2 = await startTrial(runner.id, alger.id, alg3a.id, new Date(), days);
  expect("no second trial after an admin end", !again2.ok && again2.code === "already-used");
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
    console.log(failures === 0 ? "\nAll free trial checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
