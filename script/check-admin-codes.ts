// Admin approval codes checks: npm run admin-codes:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded codes are never changed: the script generates its own batch of 1000
// codes in Oran 3A, redeems one with a temporary student (from Alger's side too: the code
// grants its own faculty year), checks the faculty scope, the support search, revoke and
// extend, then deletes everything it created. Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { deadlineFromDay, defaultDeadlineDay } from "@/lib/admin/codes";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/server/auth";
import * as codes from "@/server/admin/codes";
import { redeemCode } from "@/server/codes";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check codes – ";
const LABEL = `${PREFIX}Rentrée Oran 3A`;
const STUDENT_EMAIL = "check-codes@tachyqcm.test";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refused(promise: Promise<unknown>, message: string): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof Error && error.message.includes(message);
  }
}

async function cleanup() {
  // The student first (its subscriptions point to the codes), then the codes and audit rows
  await prisma.user.deleteMany({ where: { email: STUDENT_EMAIL } });
  await prisma.approvalCode.deleteMany({ where: { batchLabel: { startsWith: PREFIX } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "approval_code_batch", entityId: { startsWith: PREFIX } } });
}

interface Ctx {
  admin: SessionUser;
  oran: string;
  alger: string;
  oranYear: string;
  algerYear: string;
}

async function checkGenerate(ctx: Ctx) {
  console.log("Generate");
  const validUntil = deadlineFromDay(defaultDeadlineDay(new Date()));
  const started = Date.now();
  const result = await codes.generateBatch(ctx.admin, ctx.oran, { facultyYearId: ctx.oranYear, count: 1000, label: LABEL, validUntil });
  console.log(`    (1000 codes in ${((Date.now() - started) / 1000).toFixed(1)} s)`);
  expect("1000 codes generated in one action", result.count === 1000);
  const rows = await prisma.approvalCode.findMany({ where: { batchLabel: LABEL }, select: { code: true, facultyYearId: true, createdById: true } });
  expect("1000 rows in the database", rows.length === 1000, String(rows.length));
  expect("all unique", new Set(rows.map((r) => r.code)).size === 1000);
  expect("all TQ-ORA-XXXX-XXXX without look-alikes", rows.every((r) => /^TQ-ORA-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(r.code)));
  expect("all for Oran 3A, created by the admin", rows.every((r) => r.facultyYearId === ctx.oranYear && r.createdById === ctx.admin.id));
  const audits = await prisma.auditLog.findMany({ where: { entityType: "approval_code_batch", entityId: LABEL }, select: { action: true, facultyId: true, after: true } });
  expect("one CREATE audit row with the faculty and the count", audits.length === 1 && audits[0].action === "CREATE" && audits[0].facultyId === ctx.oran && (audits[0].after as { count?: number }).count === 1000);

  expect(
    "same label (other case / accents) refused",
    await refused(codes.generateBatch(ctx.admin, ctx.oran, { facultyYearId: ctx.oranYear, count: 1, label: LABEL.toUpperCase().replace("é", "e"), validUntil }), "existe déjà"),
  );
  expect(
    "Alger's faculty year refused from Oran",
    await refused(codes.generateBatch(ctx.admin, ctx.oran, { facultyYearId: ctx.algerYear, count: 1, label: `${PREFIX}autre`, validUntil }), "Introuvable"),
  );
  expect("no code left by the refusals", (await prisma.approvalCode.count({ where: { batchLabel: `${PREFIX}autre` } })) === 0);
}

async function checkScope(ctx: Ctx) {
  console.log("Faculty scope");
  const [oran, alger] = await Promise.all([codes.listBatches(ctx.oran), codes.listBatches(ctx.alger)]);
  const row = oran.batches.find((b) => b.label === LABEL);
  expect("Oran lists the batch with its counts", row?.total === 1000 && row.used === 0 && row.status === "running" && row.levels === "3A");
  expect("Alger never lists it", !alger.batches.some((b) => b.label === LABEL));
  expect("Alger can't open it", (await codes.getBatch(ctx.alger, LABEL)) === null);
  expect("Alger can't revoke it", await refused(codes.revokeUnused(ctx.admin, ctx.alger, LABEL), "Introuvable"));
  expect("Alger can't extend it", await refused(codes.extendBatch(ctx.admin, ctx.alger, LABEL, new Date(Date.now() + 864e5)), "Introuvable"));
}

async function checkRedeemAndSearch(ctx: Ctx, studentId: string) {
  console.log("Redeem and search");
  const [first, second] = await prisma.approvalCode.findMany({ where: { batchLabel: LABEL }, orderBy: { code: "asc" }, take: 2, select: { code: true } });
  const redeemed = await redeemCode(studentId, first.code.toLowerCase().replace(/-/g, " "));
  expect("a generated code redeems (typed lowercase without dashes)", redeemed.ok);
  expect("it grants Oran 3A", redeemed.ok && redeemed.facultySlug === "oran");
  const sub = await prisma.subscription.findFirst({ where: { userId: studentId }, select: { facultyYearId: true } });
  expect("subscription on Oran's faculty year", sub?.facultyYearId === ctx.oranYear);

  const found = await codes.findCode(first.code);
  expect("search finds who redeemed it", found.found && found.lookup.usedBy?.email === STUDENT_EMAIL && found.lookup.status === "used");
  expect("search shows the subscription and Oran", found.found && found.lookup.subscription !== null && found.lookup.faculty.slug === "oran");
  const unknown = await codes.findCode("TQ-ORA-ZZZZ-ZZZZ");
  expect("an unknown Oran code names the faculty", !unknown.found && unknown.reason === "unknown" && unknown.facultyName === "Oran");
  expect("garbage is a format error", (await codes.findCode("bonjour")).found === false);

  const batch = await codes.getBatch(ctx.oran, LABEL);
  expect("batch page counts 1 used, 999 available", batch?.counts.used === 1 && batch.counts.available === 999);
  expect("batch row shows the student", batch?.codes.find((c) => c.code === first.code)?.usedBy?.email === STUDENT_EMAIL);
  return second.code;
}

async function checkRevokeExtend(ctx: Ctx, studentId: string, spare: string) {
  console.log("Revoke and extend");
  const revoked = await codes.revokeUnused(ctx.admin, ctx.oran, LABEL);
  expect("revoke touches the 999 unused codes", revoked.count === 999, String(revoked.count));
  const afterRevoke = await codes.getBatch(ctx.oran, LABEL);
  expect("they read Révoqué, the used one stays Utilisé", afterRevoke?.counts.revoked === 999 && afterRevoke.counts.used === 1);
  expect("redeem refuses a revoked code", !(await redeemCode(studentId, spare)).ok);
  const search = await codes.findCode(spare);
  expect("search says Révoqué", search.found && search.lookup.status === "revoked");
  expect("revoking again is refused (nothing left)", await refused(codes.revokeUnused(ctx.admin, ctx.oran, LABEL), "Aucun code"));
  const list = (await codes.listBatches(ctx.oran)).batches.find((b) => b.label === LABEL);
  expect("the list shows the batch Expiré", list?.status === "expired" && list.expired === 999);

  const extended = await codes.extendBatch(ctx.admin, ctx.oran, LABEL, deadlineFromDay(defaultDeadlineDay(new Date())));
  expect("extend gives the 999 unused codes a new deadline", extended.count === 999);
  expect("they are Disponible again", (await codes.getBatch(ctx.oran, LABEL))?.counts.available === 999);

  await prisma.approvalCode.update({ where: { code: spare }, data: { validUntil: new Date(Date.now() - 60_000) } });
  expect("redeem refuses an expired code", !(await redeemCode(studentId, spare)).ok);
  const expired = await codes.findCode(spare);
  expect("search says Expiré (not Révoqué)", expired.found && expired.lookup.status === "expired");
  const audits = await prisma.auditLog.count({ where: { entityType: "approval_code_batch", entityId: LABEL, facultyId: ctx.oran, action: "UPDATE" } });
  expect("revoke and extend audited", audits === 2, String(audits));
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const [oran, alger] = await Promise.all(["oran", "alger"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!oran || !alger) throw new Error("No Oran / Alger faculty: run `npm run seed:demo` first");
  const [oranYear, algerYear] = await Promise.all(
    [oran.id, alger.id].map((facultyId) => prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } })),
  );
  const ctx: Ctx = { admin: { id: admin.id, role: "ADMIN", sessionId: "check", verified: true }, oran: oran.id, alger: alger.id, oranYear: oranYear.id, algerYear: algerYear.id };

  await cleanup(); // leftovers of a crashed run
  try {
    const student = await prisma.user.create({ data: { email: STUDENT_EMAIL, name: "Check codes", emailVerified: new Date() }, select: { id: true } });
    await checkGenerate(ctx);
    await checkScope(ctx);
    const spare = await checkRedeemAndSearch(ctx, student.id);
    await checkRevokeExtend(ctx, student.id, spare);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
    const left = await prisma.approvalCode.count({ where: { batchLabel: { startsWith: PREFIX } } });
    expect("cleanup: nothing left", left === 0 && (await prisma.user.count({ where: { email: STUDENT_EMAIL } })) === 0);
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin codes checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
