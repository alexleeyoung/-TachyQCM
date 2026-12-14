// "Supprimer mon compte" checks: npm run delete-account:check
//
// Calls the real service against the dev branch (refused anywhere else, like the demo seed) with
// temporary accounts, deleted at the end (and their kept receipts and audit rows). Checks: the
// info lists running access and counts; a wrong password, an empty one or a wrong word refuse
// and delete nothing; the right password deletes the account, its sessions, subscriptions and
// verification links, keeps the receipt (user set to null) and writes a self-delete audit row;
// a Google-only account deletes with SUPPRIMER (any case); staff are refused.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

type Deletion = typeof import("@/server/account-deletion");
let deletion: Deletion;

let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const RUN = Date.now();
const emailOf = (tag: string) => `delete-check-${tag}-${RUN}@tachyqcm.test`;
const created: string[] = [];
const proofs: string[] = [];

async function tempUser(tag: string, password: string | null, role: "USER" | "SUB_ADMIN" = "USER"): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: emailOf(tag),
      name: `Delete check ${tag}`,
      role,
      emailVerified: new Date(),
      passwordHash: password ? await bcrypt.hash(password, 4) : null,
    },
    select: { id: true },
  });
  created.push(user.id);
  return user.id;
}

const exists = async (id: string) => (await prisma.user.count({ where: { id } })) === 1;

async function checkPassword() {
  console.log("Email + password account");
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { isActive: true }, select: { id: true } });
  const id = await tempUser("student", "bon-mdp1");
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId: id, facultyYearId: year.id, source: "ADMIN_GRANT", startsAt: new Date(now - 1000), expiresAt: new Date(now + 30 * 86_400_000) },
  });
  await prisma.studySession.create({
    data: { userId: id, facultyYearId: year.id, name: "Check", mode: "BY_QCM", questionsCount: 0 },
  });
  const proof = await prisma.paymentProof.create({
    data: { userId: id, facultyYearId: year.id, amountDzd: 1000, imageSha256: `check-${RUN}`, status: "REJECTED" },
    select: { id: true },
  });
  proofs.push(proof.id);
  await prisma.verificationToken.create({ data: { identifier: emailOf("student"), token: `check-${RUN}`, expires: new Date(now + 60_000) } });

  const info = await deletion.getAccountDeletionInfo(id);
  expect("info: password account", info?.hasPassword === true);
  expect("info: one running access with 30 days left", info?.running.length === 1 && info.running[0].daysLeft === 30, JSON.stringify(info?.running));
  expect("info: one session counted", info?.counts.sessions === 1);

  expect("wrong password refused", (await deletion.deleteOwnAccount(id, "faux-mdp1")) === "wrong-password");
  expect("the word doesn't replace the password", (await deletion.deleteOwnAccount(id, "SUPPRIMER")) === "wrong-password");
  expect("account still there after the refusals", await exists(id));

  expect("right password deletes", (await deletion.deleteOwnAccount(id, "bon-mdp1")) === "ok");
  expect("account gone", !(await exists(id)));
  expect("sessions gone", (await prisma.studySession.count({ where: { userId: id } })) === 0);
  expect("subscriptions gone", (await prisma.subscription.count({ where: { userId: id } })) === 0);
  expect("verification links gone", (await prisma.verificationToken.count({ where: { identifier: emailOf("student") } })) === 0);
  const kept = await prisma.paymentProof.findUnique({ where: { id: proof.id }, select: { userId: true } });
  expect("receipt kept without its user", kept !== null && kept.userId === null);
  const audit = await prisma.auditLog.findFirst({ where: { entityType: "user", entityId: id, action: "DELETE" }, select: { actorId: true, before: true } });
  const before = audit?.before as { self?: boolean; email?: string } | undefined;
  expect("self-delete audit row", before?.self === true && before.email === emailOf("student"));
  expect("audit actor set to null with the user", audit?.actorId === null);
  expect("second call: missing", (await deletion.deleteOwnAccount(id, "bon-mdp1")) === "missing");
}

async function checkGoogle() {
  console.log("Google-only account");
  const id = await tempUser("google", null);
  expect("info: no password", (await deletion.getAccountDeletionInfo(id))?.hasPassword === false);
  expect("wrong word refused", (await deletion.deleteOwnAccount(id, "supprime")) === "wrong-word");
  expect("still there", await exists(id));
  expect("SUPPRIMER in lower case with spaces deletes", (await deletion.deleteOwnAccount(id, "  supprimer ")) === "ok");
  expect("gone", !(await exists(id)));
}

async function checkStaff() {
  console.log("Staff");
  const id = await tempUser("staff", "bon-mdp1", "SUB_ADMIN");
  expect("sub admin refused (D2)", (await deletion.deleteOwnAccount(id, "bon-mdp1")) === "staff");
  expect("sub admin still there", await exists(id));
}

async function main() {
  deletion = await import("@/server/account-deletion");
  await checkPassword();
  await checkGoogle();
  await checkStaff();
}

async function run() {
  try {
    await main();
  } finally {
    await prisma.paymentProof.deleteMany({ where: { id: { in: proofs } } });
    await prisma.auditLog.deleteMany({ where: { entityType: "user", entityId: { in: created } } });
    await prisma.user.deleteMany({ where: { id: { in: created } } });
    await prisma.$disconnect();
  }
  if (failures > 0) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll delete account checks passed");
}

void run();
