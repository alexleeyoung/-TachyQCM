// Admin users checks: npm run admin-users:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the demo
// seed). Temporary accounts (a student, a second student) get grants, ends, a receipt period,
// a role change and a deletion; the list, the user page and the guards are checked on them.
// Everything it created is deleted at the end. Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { usersStateFromParams } from "@/lib/admin/users";
import { prisma } from "@/lib/prisma";
import { getAccessibleFacultyYearIds, getFacultyAccess } from "@/server/access";
import * as users from "@/server/admin/users";
import { grantYear } from "@/server/subscriptions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const STUDENT_EMAIL = "check-users@tachyqcm.test";
const STUDENT_NAME = "Amine Bénali-Vérif";
const OTHER_EMAIL = "check-users-2@tachyqcm.test";
let failures = 0;
let questionId: string | null = null;
/** Ids that disappear with a deleted account, kept to delete their audit rows. */
const tracked = { users: new Set<string>(), subscriptions: new Set<string>() };

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

/** The service's refusal message, or null when it succeeded. */
async function refusal(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function cleanup() {
  if (questionId) await prisma.question.deleteMany({ where: { id: questionId } });
  const found = await prisma.user.findMany({ where: { email: { in: [STUDENT_EMAIL, OTHER_EMAIL] } }, select: { id: true } });
  const ids = [...new Set([...found.map((u) => u.id), ...tracked.users])];
  // Deleted accounts leave receipts behind (SetNull): find them by their marker
  const proofIds = (await prisma.paymentProof.findMany({ where: { imageSha256: { startsWith: "check-users-" } }, select: { id: true } })).map((p) => p.id);
  const subIds = (
    await prisma.subscription.findMany({ where: { OR: [{ userId: { in: ids } }, { paymentProofId: { in: proofIds } }] }, select: { id: true } })
  ).map((s) => s.id);
  await prisma.subscription.deleteMany({ where: { id: { in: subIds } } });
  await prisma.paymentProof.deleteMany({ where: { id: { in: proofIds } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "subscription", entityId: { in: [...subIds, ...tracked.subscriptions] } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "user", OR: [{ entityId: { in: ids } }, { before: { path: ["email"], string_starts_with: "check-users" } }] } });
  for (const id of ids) {
    await prisma.$executeRaw`DELETE FROM audit_logs WHERE entity_type = 'faculty' AND (after->>'staffAdded' = ${id} OR before->>'staffRemoved' = ${id})`;
  }
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

async function facultyYear(faculty: string, level: string) {
  return prisma.facultyYear.findFirstOrThrow({
    where: { faculty: { slug: faculty }, studyYear: { slug: level } },
    select: { id: true, facultyId: true, studyYearId: true },
  });
}

async function latestExpiry(userId: string, facultyYearId: string) {
  const row = await prisma.subscription.findFirst({ where: { userId, facultyYearId }, orderBy: { expiresAt: "desc" }, select: { expiresAt: true } });
  return row?.expiresAt ?? null;
}

const listOf = (params: Record<string, string>) => users.listUsersAdmin(usersStateFromParams({ size: "100", ...params }));

async function main() {
  await cleanup();
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true, email: true } });
  const [alger3a, oran3a] = await Promise.all([facultyYear("alger", "3a"), facultyYear("oran", "3a")]);
  const student = await prisma.user.create({ data: { email: STUDENT_EMAIL, name: STUDENT_NAME, emailVerified: new Date() }, select: { id: true } });
  const other = await prisma.user.create({ data: { email: OTHER_EMAIL, name: "Karim Vérif" }, select: { id: true } });
  tracked.users.add(student.id).add(other.id);

  console.log("Grants");
  const yearGrant = await users.grantSubscription(admin.id, { userId: student.id, facultyYearId: alger3a.id, length: { kind: "year" }, reason: "Compensation bug du 03/12" });
  const firstEnd = await latestExpiry(student.id, alger3a.id);
  expect("a year is granted in 3A · Alger", yearGrant.label === "3A · Alger" && firstEnd !== null);
  const monthGrant = await users.grantSubscription(admin.id, { userId: student.id, facultyYearId: alger3a.id, length: { kind: "month" }, reason: "Un mois de plus" });
  expect("a second grant starts at the current expiry (no day lost)", monthGrant.startsAt === firstEnd!.toISOString());
  const algerBefore = await latestExpiry(student.id, alger3a.id);
  await users.grantSubscription(admin.id, { userId: student.id, facultyYearId: oran3a.id, length: { kind: "year" }, reason: "Test Oran" });
  expect("a grant in Oran never changes Alger", (await latestExpiry(student.id, alger3a.id))?.getTime() === algerBefore?.getTime());
  const access = await getAccessibleFacultyYearIds(student.id, alger3a.facultyId);
  expect("the student can open 3A · Alger at once", access.includes(alger3a.id));
  const tooEarly = await refusal(() =>
    users.grantSubscription(admin.id, { userId: student.id, facultyYearId: alger3a.id, length: { kind: "until", end: new Date(Date.now() + 86_400_000) }, reason: "Trop tôt" }),
  );
  expect("a custom end before the current coverage is refused", tooEarly?.includes("déjà couvert") ?? false, tooEarly ?? "accepted");
  const grantAudits = await prisma.auditLog.count({ where: { entityType: "subscription", action: "CREATE", actorId: admin.id, after: { path: ["userId"], equals: student.id } } });
  expect("each grant wrote a CREATE audit row with the reason", grantAudits === 3);

  console.log("Ending a period");
  // A receipt period: the end must keep the receipt and the row
  const proof = await prisma.paymentProof.create({
    data: { userId: student.id, facultyYearId: oran3a.id, amountDzd: 2700, imageSha256: `check-users-${Date.now()}`, status: "APPROVED" },
    select: { id: true },
  });
  const receiptSub = await prisma.$transaction((tx) => grantYear(tx, student.id, oran3a.id, { source: "RECEIPT", paymentProofId: proof.id }), {
    timeout: 15_000,
  });
  const oranRows = await prisma.subscription.findMany({ where: { userId: student.id, facultyYearId: oran3a.id }, orderBy: { startsAt: "asc" }, select: { id: true, expiresAt: true } });
  const running = oranRows[0];
  const stale = await refusal(() => users.endSubscription(admin.id, { subscriptionId: running.id, endAt: "now", reason: "Test", expectedExpiresAt: new Date(0).toISOString() }));
  expect("a stale end is refused", stale?.includes("entre-temps") ?? false, stale ?? "accepted");
  await users.endSubscription(admin.id, { subscriptionId: running.id, endAt: "now", reason: "Remboursé", expectedExpiresAt: running.expiresAt.toISOString() });
  await users.endSubscription(admin.id, { subscriptionId: receiptSub.id, endAt: "now", reason: "Remboursé", expectedExpiresAt: receiptSub.expiresAt.toISOString() });
  // The running 3A · Alger grant still opens 3A · Oran by visit (cross-faculty part 1)
  const oranAccess = (await getFacultyAccess(student.id, oran3a.facultyId)).find((a) => a.id === oran3a.id);
  expect("ending every Oran period ends the direct access (3A · Oran stays open by visit via Alger)", oranAccess?.via === "visit", oranAccess?.via ?? "closed");
  const receiptRow = await prisma.subscription.findUnique({ where: { id: receiptSub.id }, select: { paymentProofId: true, expiresAt: true, startsAt: true } });
  expect("the receipt period is kept, still linked to its receipt", receiptRow?.paymentProofId === proof.id && receiptRow.expiresAt > receiptRow.startsAt);
  const ended = await prisma.subscription.findUniqueOrThrow({ where: { id: running.id }, select: { expiresAt: true } });
  const again = await refusal(() => users.endSubscription(admin.id, { subscriptionId: running.id, endAt: "now", reason: "Encore", expectedExpiresAt: ended.expiresAt.toISOString() }));
  expect("ending a finished period is refused", again === "Cette période est déjà terminée.", again ?? "accepted");

  console.log("List");
  const byName = await listOf({ q: "benali verif" });
  expect("found by name without accents", byName.rows.some((r) => r.id === student.id));
  const byEmail = await listOf({ q: "CHECK-USERS@" });
  expect("found by email, any case", byEmail.rows.length === 1 && byEmail.rows[0].id === student.id);
  const row = byEmail.rows[0];
  expect("chips show the running year only: 3A · Alger", row?.years.length === 1 && row.years[0].label === "3A · Alger", row?.years.map((y) => y.label).join(", "));
  expect("status Abonné", row?.status === "subscribed");
  const algerFilter = await listOf({ q: "verif", faculty: alger3a.facultyId });
  const oranFilter = await listOf({ q: "verif", faculty: oran3a.facultyId });
  expect("faculty filter: in Alger, not in Oran (ended)", algerFilter.rows.some((r) => r.id === student.id) && !oranFilter.rows.some((r) => r.id === student.id));
  const never = await listOf({ q: "verif", status: "never" });
  expect("status filter: the second student was never subscribed", never.rows.length === 1 && never.rows[0].id === other.id);
  const unverified = await listOf({ q: "verif", verified: "no" });
  expect("email filter", unverified.rows.length === 1 && unverified.rows[0].id === other.id);
  const summary = await users.getUsersSummary();
  expect("header counts", summary.users >= 2 && summary.subscribers >= 1);

  console.log("User page");
  const detail = await users.getUserDetail(admin.id, student.id);
  const alger = detail?.subscriptions.find((g) => g.name === "Alger");
  expect("subscriptions grouped by faculty", detail?.subscriptions.length === 2 && alger?.periods.length === 2);
  expect("future renewal on top", alger?.periods[0].status === "upcoming" && alger.periods[1].status === "active");
  const grant = alger?.periods[1].origin;
  expect("grant reason read from the audit log", grant?.kind === "grant" && grant.reason === "Compensation bug du 03/12");
  const opensAlso = alger?.periods[1].opensAlso ?? [];
  expect("the running period lists what it opens elsewhere (« Ouvre aussi »)", opensAlso.includes("3A · Oran"), opensAlso.join(", ") || "nothing");
  expect("an upcoming period lists nothing", alger?.periods[0].opensAlso.length === 0);
  const oranGroup = detail?.subscriptions.find((g) => g.name === "Oran");
  expect("ended periods show the reason", oranGroup?.periods.every((p) => p.status === "expired" && p.ended?.reason === "Remboursé") ?? false);
  expect("the receipt is listed", detail?.proofs.some((p) => p.id === proof.id) ?? false);
  expect("not self, not the last admin", detail?.isSelf === false && detail.isLastAdmin === false);
  expect("unknown id → null", (await users.getUserDetail(admin.id, "nope")) === null);

  console.log("Active session");
  await prisma.user.update({ where: { id: student.id }, data: { activeSessionId: "check-sid", activeSessionAt: new Date(), activeSessionLabel: "Android – Chrome" } });
  await users.clearActiveSession(admin.id, student.id);
  const cleared = await prisma.user.findUnique({ where: { id: student.id }, select: { activeSessionId: true } });
  expect("Déconnecter frees the account", cleared?.activeSessionId === null);
  expect("a second Déconnecter is refused", (await refusal(() => users.clearActiveSession(admin.id, student.id))) !== null);

  console.log("Roles");
  const self = await refusal(() => users.setRole(admin.id, { userId: admin.id, role: "USER", expectedRole: "ADMIN", facultyIds: [] }));
  expect("self-demotion refused", self?.includes("propre rôle") ?? false, self ?? "accepted");
  const noFaculty = await refusal(() => users.setRole(admin.id, { userId: other.id, role: "SUB_ADMIN", expectedRole: "USER", facultyIds: [] }));
  expect("a new sub admin without faculty is refused", noFaculty?.includes("faculté") ?? false, noFaculty ?? "accepted");
  const staleRole = await refusal(() => users.setRole(admin.id, { userId: other.id, role: "SUB_ADMIN", expectedRole: "SUB_ADMIN", facultyIds: [oran3a.facultyId] }));
  expect("a stale role change is refused", staleRole?.includes("entre-temps") ?? false, staleRole ?? "accepted");
  await prisma.user.update({ where: { id: other.id }, data: { activeSessionId: "check-sid-2" } });
  await users.setRole(admin.id, { userId: other.id, role: "SUB_ADMIN", expectedRole: "USER", facultyIds: [oran3a.facultyId] });
  const promoted = await prisma.user.findUnique({ where: { id: other.id }, select: { role: true, activeSessionId: true, staffFaculties: { select: { facultyId: true } } } });
  expect("promoted with one faculty, student device logged out", promoted?.role === "SUB_ADMIN" && promoted.staffFaculties.length === 1 && promoted.activeSessionId === null);
  const last = await refusal(() => users.removeStaffFaculty(admin.id, other.id, oran3a.facultyId));
  expect("removing the last faculty is refused", last?.includes("au moins une faculté") ?? false, last ?? "accepted");
  await users.addStaffFaculty(admin.id, other.id, alger3a.facultyId);
  await users.removeStaffFaculty(admin.id, other.id, oran3a.facultyId);
  const moved = await prisma.staffFaculty.findMany({ where: { userId: other.id }, select: { facultyId: true } });
  expect("faculties added and removed", moved.length === 1 && moved[0].facultyId === alger3a.facultyId);
  const subAdmins = await listOf({ q: "karim verif", faculty: alger3a.facultyId });
  expect("faculty filter also finds the faculty's sub admins", subAdmins.rows.some((r) => r.id === other.id && r.staffFaculties.includes("Alger")));
  await users.setRole(admin.id, { userId: other.id, role: "USER", expectedRole: "SUB_ADMIN", facultyIds: [] });
  const demoted = await prisma.user.findUnique({ where: { id: other.id }, select: { role: true, _count: { select: { staffFaculties: true } } } });
  expect("back to student, faculties removed", demoted?.role === "USER" && demoted._count.staffFaculties === 0);
  const roleAudits = await prisma.auditLog.count({ where: { entityType: "user", entityId: other.id, action: "UPDATE" } });
  expect("role changes audited", roleAudits === 2);

  console.log("Delete");
  for (const s of await prisma.subscription.findMany({ where: { userId: student.id }, select: { id: true } })) tracked.subscriptions.add(s.id);
  const exam = await prisma.question.findFirstOrThrow({ where: { deletedAt: null }, select: { examId: true, courseId: true } });
  questionId = (
    await prisma.question.create({
      data: { examId: exam.examId, courseId: exam.courseId, questionType: "QCS", position: 9999, statement: "Question de vérification (check-users)", createdById: student.id },
      select: { id: true },
    })
  ).id;
  const selfDelete = await refusal(() => users.deleteUser(admin.id, admin.id, admin.email));
  expect("self-delete refused", selfDelete?.includes("propre compte") ?? false, selfDelete ?? "accepted");
  const wrongEmail = await refusal(() => users.deleteUser(admin.id, student.id, "autre@exemple.com"));
  expect("a wrong typed email is refused", wrongEmail?.includes("ne correspond pas") ?? false, wrongEmail ?? "accepted");
  await users.deleteUser(admin.id, student.id, STUDENT_EMAIL.toUpperCase());
  const [gone, keptProof, keptQuestion, audit] = await Promise.all([
    prisma.user.findUnique({ where: { id: student.id }, select: { id: true } }),
    prisma.paymentProof.findUnique({ where: { id: proof.id }, select: { userId: true } }),
    prisma.question.findUnique({ where: { id: questionId }, select: { createdById: true } }),
    prisma.auditLog.findFirst({ where: { entityType: "user", entityId: student.id, action: "DELETE" }, select: { before: true } }),
  ]);
  expect("the account is gone", gone === null);
  expect("the receipt stays, without the account", keptProof !== null && keptProof.userId === null);
  expect("the question they wrote stays", keptQuestion !== null && keptQuestion.createdById === null);
  const before = audit?.before as { email?: string; counts?: { subscriptions?: number } } | undefined;
  expect("audited with the email and the counts", before?.email === STUDENT_EMAIL && before.counts?.subscriptions === 4, JSON.stringify(before));
  expect("its subscriptions went with it", (await prisma.subscription.count({ where: { userId: student.id } })) === 0);
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(async () => {
    await cleanup().catch((e) => console.error("cleanup failed", e));
    const left = await prisma.user.count({ where: { email: { in: [STUDENT_EMAIL, OTHER_EMAIL] } } });
    expect("cleaned up", left === 0);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll users checks passed." : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
