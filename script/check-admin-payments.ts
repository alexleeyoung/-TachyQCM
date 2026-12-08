// Admin payments checks: npm run admin-payments:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). A temporary student sends three receipts (Alger 3A, Oran 3A, Alger Résidanat):
// one is approved (once), one rejected (once), one stays in the queue. Then the history
// search, filters and detail are checked, and the revenue of the last months is compared
// with a plain sum of approved receipts grouped by Algiers month. Everything it created is
// deleted at the end. Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { algiersMonth, historyStateFromParams, shiftMonth } from "@/lib/admin/payments";
import { prisma } from "@/lib/prisma";
import * as proofs from "@/server/payment-proofs";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const STUDENT_EMAIL = "check-payments@tachyqcm.test";
const STUDENT_NAME = "Yasmine Bénali-Vérif";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function cleanup() {
  const user = await prisma.user.findUnique({ where: { email: STUDENT_EMAIL }, select: { id: true } });
  if (!user) return;
  const ids = (await prisma.paymentProof.findMany({ where: { userId: user.id }, select: { id: true } })).map((p) => p.id);
  // Subscriptions point to the receipts (Restrict): them first, then receipts, audit rows, the student
  await prisma.subscription.deleteMany({ where: { userId: user.id } });
  await prisma.paymentProof.deleteMany({ where: { id: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "payment_proof", entityId: { in: ids } } });
  await prisma.user.delete({ where: { id: user.id } });
}

async function facultyYear(faculty: string, level: string) {
  return prisma.facultyYear.findFirstOrThrow({
    where: { faculty: { slug: faculty }, studyYear: { slug: level } },
    select: { id: true, facultyId: true, studyYearId: true },
  });
}

/** A receipt as the upload would store it, without the image (not needed by the review). */
function newProof(userId: string, facultyYearId: string, amountDzd: number) {
  return prisma.paymentProof.create({
    data: { userId, facultyYearId, amountDzd, imageSha256: `check-${facultyYearId}-${Date.now()}-${Math.random()}`, reference: null },
    select: { id: true },
  });
}

const historyOf = (params: Record<string, string>, facultyId: string | null = null) =>
  proofs.listProofHistory(historyStateFromParams({ size: "100", ...params }), facultyId);

/** Plain sum of approved receipts per Algiers month (the reference for the revenue strip). */
async function plainMonthlySums(facultyId: string | null) {
  const rows = await prisma.paymentProof.findMany({
    where: { status: "APPROVED", reviewedAt: { not: null }, ...(facultyId ? { facultyYear: { facultyId } } : {}) },
    select: { amountDzd: true, reviewedAt: true },
  });
  const sums = new Map<string, { amount: number; count: number }>();
  for (const r of rows) {
    const month = algiersMonth(r.reviewedAt!);
    const s = sums.get(month) ?? { amount: 0, count: 0 };
    sums.set(month, { amount: s.amount + r.amountDzd, count: s.count + 1 });
  }
  return sums;
}

async function main() {
  await cleanup();
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true } });
  const [alger3a, oran3a, algerRes] = await Promise.all([facultyYear("alger", "3a"), facultyYear("oran", "3a"), facultyYear("alger", "residanat")]);
  const student = await prisma.user.create({
    data: { email: STUDENT_EMAIL, name: STUDENT_NAME, emailVerified: new Date() },
    select: { id: true },
  });
  const month = algiersMonth(new Date());
  const before = await proofs.getRevenueSummary(month, null);

  const a = await newProof(student.id, alger3a.id, 3100);
  const b = await newProof(student.id, oran3a.id, 2700);
  const c = await newProof(student.id, algerRes.id, 7300);

  console.log("Queue");
  const algerQueue = await proofs.listPendingProofs(alger3a.facultyId);
  expect("Alger's queue has both Alger receipts, not Oran's", algerQueue.some((p) => p.id === a.id) && algerQueue.some((p) => p.id === c.id) && !algerQueue.some((p) => p.id === b.id));
  const chips = await proofs.listPaymentFaculties();
  expect("faculty chips count Oran's pending receipt", (chips.find((f) => f.id === oran3a.facultyId)?.pending ?? 0) >= 1);
  expect("labels are \"3A · Alger\"", algerQueue.find((p) => p.id === a.id)?.yearName === "3A · Alger");

  expect("approve", await proofs.approvePaymentProof(a.id, admin.id));
  expect("approve again refused", !(await proofs.approvePaymentProof(a.id, admin.id)));
  expect("reject", await proofs.rejectPaymentProof(b.id, admin.id, "Montant incorrect : 2 000 DA"));
  expect("reject again refused", !(await proofs.rejectPaymentProof(b.id, admin.id, "Reçu illisible")));
  expect("approve after a rejection refused", !(await proofs.approvePaymentProof(b.id, admin.id)));
  const subscriptions = await prisma.subscription.findMany({ where: { userId: student.id }, select: { paymentProofId: true, source: true } });
  expect("exactly one subscription, from the approved receipt", subscriptions.length === 1 && subscriptions[0].paymentProofId === a.id && subscriptions[0].source === "RECEIPT");
  const queueAfter = await proofs.listPendingProofs();
  expect("reviewed receipts leave the queue, the third stays", !queueAfter.some((p) => p.id === a.id || p.id === b.id) && queueAfter.some((p) => p.id === c.id));

  console.log("History");
  const byName = await historyOf({ q: "benali verif" });
  expect("found by name without accents", byName.rows.some((r) => r.id === a.id) && byName.rows.some((r) => r.id === b.id));
  expect("pending receipts are not in the history", !byName.rows.some((r) => r.id === c.id));
  const byEmail = await historyOf({ q: "CHECK-PAYMENTS@" });
  expect("found by email, any case", byEmail.rows.length === 2);
  expect("no match for another name", (await historyOf({ q: "benali zzz" })).rows.length === 0);
  const oranOnly = await historyOf({ q: "benali" }, oran3a.facultyId);
  expect("faculty filter: Oran shows only the Oran receipt", oranOnly.rows.length === 1 && oranOnly.rows[0].id === b.id && oranOnly.rows[0].facultyName === "Oran");
  const approvedOnly = await historyOf({ q: "benali", status: "approved" });
  expect("status filter", approvedOnly.rows.length === 1 && approvedOnly.rows[0].status === "APPROVED");
  const level = await historyOf({ q: "benali", level: oran3a.studyYearId });
  expect("level filter: 3A of every faculty", level.rows.length === 2 && level.rows.every((r) => r.level === "3A"));
  const reviewer = await historyOf({ q: "benali", reviewer: admin.id });
  expect("reviewer filter", reviewer.rows.length === 2 && reviewer.reviewers.some((r) => r.id === admin.id));
  const future = await historyOf({ q: "benali", from: `${shiftMonth(month, 1)}-01` });
  expect("date filter", future.rows.length === 0);
  const sorted = await historyOf({ q: "benali", sort: "amount" });
  expect("sort by amount", sorted.rows[0]?.id === a.id);
  const pastEnd = await historyOf({ q: "benali", page: "9" });
  expect("a page past the end shows the last page", pastEnd.rows.length === 2 && pastEnd.window.page === 1 && pastEnd.total === 2);

  console.log("Detail");
  const detailA = await proofs.getProofDetail(a.id);
  expect("approved: subscription dates and reviewer", detailA?.status === "APPROVED" && detailA.subscription !== null && detailA.reviewedAt !== null && detailA.reviewerName !== null);
  const detailB = await proofs.getProofDetail(b.id);
  expect("rejected: the reason, no subscription", detailB?.rejectionReason === "Montant incorrect : 2 000 DA" && detailB.subscription === null);
  expect("unknown id → null", (await proofs.getProofDetail("nope")) === null);

  console.log("Revenue");
  const after = await proofs.getRevenueSummary(month, null);
  expect("this month grew by the approved amount only", after.current.amount - before.current.amount === 3100 && after.current.count - before.current.count === 1);
  for (const facultyId of [null, alger3a.facultyId, oran3a.facultyId]) {
    const sums = await plainMonthlySums(facultyId);
    for (let i = 0; i < 4; i++) {
      const m = shiftMonth(month, -i);
      const summary = await proofs.getRevenueSummary(m, facultyId);
      const expected = sums.get(m) ?? { amount: 0, count: 0 };
      const expectedPrevious = sums.get(shiftMonth(m, -1)) ?? { amount: 0, count: 0 };
      const scope = facultyId ? (facultyId === alger3a.facultyId ? "Alger" : "Oran") : "all";
      expect(
        `${m} (${scope}) matches the plain sum: ${expected.amount} DA, ${expected.count} reçus`,
        summary.current.amount === expected.amount && summary.current.count === expected.count && summary.previous.amount === expectedPrevious.amount,
        `${summary.current.amount} / ${summary.current.count}, previous ${summary.previous.amount}`,
      );
      if (facultyId && summary.levels) {
        const levelSum = summary.levels.reduce((s, l) => s + l.amount, 0);
        expect(`${m} (${scope}) levels add up to the total`, levelSum === summary.current.amount);
      }
    }
  }
  const all = await proofs.getRevenueSummary(month, null);
  expect("faculties add up to the total", all.faculties.reduce((s, f) => s + f.amount, 0) === all.current.amount);

  // Month boundary in Algiers time (UTC+1): 30 Nov 23:30 UTC is already 1 Dec in Algiers
  const nov = "2026-11";
  const dec = "2026-12";
  const [beforeNov, beforeDec] = await Promise.all([proofs.getRevenueSummary(nov, null), proofs.getRevenueSummary(dec, null)]);
  await prisma.paymentProof.update({ where: { id: a.id }, data: { reviewedAt: new Date("2026-11-30T23:30:00Z") } });
  const [lateNov, lateDec] = await Promise.all([proofs.getRevenueSummary(nov, null), proofs.getRevenueSummary(dec, null)]);
  await prisma.paymentProof.update({ where: { id: a.id }, data: { reviewedAt: new Date("2026-11-30T22:30:00Z") } });
  const [earlyNov, earlyDec] = await Promise.all([proofs.getRevenueSummary(nov, null), proofs.getRevenueSummary(dec, null)]);
  const base = { nov: beforeNov.current.amount - (month === nov ? 3100 : 0), dec: beforeDec.current.amount - (month === dec ? 3100 : 0) };
  expect("approved 30 Nov 23:30 UTC counts in December (Algiers)", lateDec.current.amount === base.dec + 3100 && lateNov.current.amount === base.nov);
  expect("approved 30 Nov 22:30 UTC counts in November (Algiers)", earlyNov.current.amount === base.nov + 3100 && earlyDec.current.amount === base.dec);
  expect("December compares with November", earlyDec.previous.amount === earlyNov.current.amount);
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(async () => {
    await cleanup().catch((e) => console.error("cleanup failed", e));
    const left = await prisma.user.count({ where: { email: STUDENT_EMAIL } });
    expect("cleaned up", left === 0);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll payments checks passed." : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
