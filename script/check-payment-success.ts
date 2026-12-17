// Payment success checks: npm run payment-success:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the demo
// seed). A temporary student redeems a code, gets a receipt approved and another rejected, an
// admin grant and a transfer; each must give exactly one notification of the right kind, and the
// success popup must show once. Everything it created is deleted at the end.
// Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { randomInt } from "node:crypto";

import { generateCode } from "@/lib/admin/codes";
import { prisma } from "@/lib/prisma";
import { formatCode } from "@/lib/subscriptions/codes";
import { grantSubscription } from "@/server/admin/users";
import { transferSubscription } from "@/server/admin/subscriptions";
import { redeemCode } from "@/server/codes";
import { listNotifications, unreadCount } from "@/server/notifications";
import { approvePaymentProof, rejectPaymentProof } from "@/server/payment-proofs";
import * as notes from "@/server/subscription-notifications";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const STUDENT_EMAIL = "check-payment-success@tachyqcm.test";
const STAFF_EMAIL = "check-payment-success-staff@tachyqcm.test";
const BATCH = "check-payment-success";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { in: [STUDENT_EMAIL, STAFF_EMAIL] } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const subs = await prisma.subscription.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
  const proofs = await prisma.paymentProof.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
  await prisma.subscription.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.paymentProof.deleteMany({ where: { id: { in: proofs.map((p) => p.id) } } });
  await prisma.approvalCode.deleteMany({ where: { batchLabel: BATCH } });
  await prisma.auditLog.deleteMany({
    where: { entityId: { in: [...subs.map((s) => s.id), ...proofs.map((p) => p.id), ...userIds] } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function facultyYear(faculty: string, level: string) {
  return prisma.facultyYear.findFirstOrThrow({
    where: { faculty: { slug: faculty }, studyYear: { slug: level } },
    select: { id: true, facultyId: true, faculty: { select: { code: true } } },
  });
}

function newProof(userId: string, facultyYearId: string) {
  return prisma.paymentProof.create({
    data: { userId, facultyYearId, amountDzd: 3000, imageSha256: `check-ps-${Date.now()}-${Math.random()}` },
    select: { id: true },
  });
}

const kindsOf = async (userId: string) =>
  (await prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { kind: true, readAt: true, popupSeenAt: true } }));

async function main() {
  await cleanup();
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true } });
  const [alger3a, algerRes, oran] = await Promise.all([
    facultyYear("alger", "3a"),
    facultyYear("alger", "residanat"),
    prisma.faculty.findFirstOrThrow({ where: { slug: "oran" }, select: { id: true } }),
  ]);
  const student = await prisma.user.create({ data: { email: STUDENT_EMAIL, name: "Vérif Paiement", emailVerified: new Date() }, select: { id: true } });

  console.log("Code (P4)");
  const code = formatCode(alger3a.faculty.code, generateCode(randomInt));
  await prisma.approvalCode.create({
    data: { code, facultyYearId: alger3a.id, batchLabel: BATCH, validUntil: new Date(Date.now() + 86_400_000) },
  });
  const redeemed = await redeemCode(student.id, code);
  expect("code redeemed with an activation id", redeemed.ok && redeemed.activationId !== null);
  let rows = await kindsOf(student.id);
  expect("one SUBSCRIPTION_ACTIVATED, already read and seen", rows.length === 1 && rows[0].kind === "SUBSCRIPTION_ACTIVATED" && !!rows[0].readAt && !!rows[0].popupSeenAt);
  expect("nothing pending for the popup", (await notes.pendingActivationCount(student.id)) === 0);
  if (redeemed.ok && redeemed.activationId) {
    const view = await notes.getActivation(student.id, redeemed.activationId);
    expect("popup data names the code and the level", view?.code === code && view.levelSlug === "3a" && view.source === "CODE" && !view.renewal);
    expect("another user can't read it", (await notes.getActivation(admin.id, redeemed.activationId)) === null);
  }

  console.log("Receipt approved (renewal of 3A)");
  const p1 = await newProof(student.id, alger3a.id);
  expect("approve", await approvePaymentProof(p1.id, admin.id));
  expect("approve again refused", !(await approvePaymentProof(p1.id, admin.id)));
  rows = await kindsOf(student.id);
  expect("one more notification, unread, popup pending", rows.length === 2 && !rows[1].readAt && !rows[1].popupSeenAt);
  expect("shell count 1", (await notes.pendingActivationCount(student.id)) === 1);
  let pending = await notes.getPendingActivations(student.id);
  expect("popup: the receipt, flagged as a renewal", pending.total === 1 && pending.items[0].source === "RECEIPT" && pending.items[0].renewal);
  expect("visit count reads other faculties", pending.items[0].visitFaculties >= 1, String(pending.items[0].visitFaculties));

  console.log("Receipt rejected (P6)");
  const p2 = await newProof(student.id, algerRes.id);
  expect("reject", await rejectPaymentProof(p2.id, admin.id, "Photo illisible"));
  rows = await kindsOf(student.id);
  expect("RECEIPT_REJECTED added, no popup", rows.length === 3 && rows[2].kind === "RECEIPT_REJECTED" && (await notes.pendingActivationCount(student.id)) === 1);

  console.log("Admin grant and transfer");
  await grantSubscription(admin.id, { userId: student.id, facultyYearId: algerRes.id, length: { kind: "month" }, reason: "Vérif" });
  rows = await kindsOf(student.id);
  expect("SUBSCRIPTION_GIFTED with the team as actor", rows.length === 4 && rows[3].kind === "SUBSCRIPTION_GIFTED");
  const resSub = await prisma.subscription.findFirstOrThrow({ where: { userId: student.id, facultyYearId: algerRes.id }, select: { id: true, expiresAt: true } });
  const gift = await prisma.notification.findFirst({ where: { subscriptionId: resSub.id }, select: { actorId: true } });
  expect("gift actor = admin", gift?.actorId === admin.id);

  const sub3a = await prisma.subscription.findFirstOrThrow({
    where: { userId: student.id, facultyYearId: alger3a.id },
    orderBy: { expiresAt: "desc" },
    select: { id: true, expiresAt: true },
  });
  await transferSubscription(admin.id, sub3a.id, oran.id, { expiresAt: sub3a.expiresAt.toISOString() }, { send: async () => {} });
  const transferred = await prisma.notification.findFirst({
    where: { userId: student.id, kind: "SUBSCRIPTION_TRANSFERRED" },
    select: { data: true },
  });
  expect("SUBSCRIPTION_TRANSFERRED with the origin faculty", (transferred?.data as { fromFaculty?: string } | null)?.fromFaculty === "Alger");

  console.log("Popup and bell");
  pending = await notes.getPendingActivations(student.id);
  // The transfer moved the receipt's (not started) period to a 1-second period ending now: no popup for it
  expect("gift and transfer pending, newest first", pending.total === 2 && pending.items[0].kind === "SUBSCRIPTION_TRANSFERRED", JSON.stringify(pending.items.map((a) => a.kind)));
  const bell = await listNotifications(student.id);
  expect("bell lists the 5 account notifications", bell.items.length === 5, String(bell.items.length));
  expect("bell links: dashboard and receipts", bell.items.some((n) => n.href === "/alger/subscription#requests") && bell.items.some((n) => n.href.startsWith("/oran/dashboard?year=3a")));
  const ids = pending.items.map((a) => a.id);
  expect("another user's dismiss changes nothing", (await notes.markActivationsSeen(admin.id, ids)) === 0);
  expect("first device marks both", (await notes.markActivationsSeen(student.id, ids)) === 2);
  expect("second device marks nothing", (await notes.markActivationsSeen(student.id, ids)) === 0);
  expect("nothing pending afterwards", (await notes.pendingActivationCount(student.id)) === 0);
  expect("receipt and rejection stay unread in the bell", (await unreadCount(student.id)) === 2);

  console.log("Staff and constraints");
  const staff = await prisma.user.create({ data: { email: STAFF_EMAIL, role: "SUB_ADMIN", emailVerified: new Date() }, select: { id: true } });
  await grantSubscription(admin.id, { userId: staff.id, facultyYearId: alger3a.id, length: { kind: "month" }, reason: "Vérif" });
  expect("staff get no notification", (await prisma.notification.count({ where: { userId: staff.id } })) === 0);
  const refused = await prisma
    .$executeRaw`INSERT INTO notifications (id, user_id, actor_count, kind, faculty_id) VALUES ('chk-bad', ${student.id}, 1, 'SUBSCRIPTION_ACTIVATED', ${alger3a.facultyId})`
    .then(() => false)
    .catch(() => true);
  expect("CHECK refuses a subscription kind without subscription_id", refused);

  console.log("Deleting the student");
  await prisma.subscription.deleteMany({ where: { userId: student.id } });
  expect("notifications of deleted periods are gone", (await prisma.notification.count({ where: { userId: student.id, subscriptionId: { not: null } } })) === 0);
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(async () => {
    await cleanup().catch((e) => console.error("cleanup failed", e));
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll payment success checks passed." : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
