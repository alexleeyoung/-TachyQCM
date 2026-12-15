// Email verification checks: npm run verification:check
//
// Calls the real services against the dev branch (refused anywhere else, like the demo seed)
// with temporary accounts, deleted at the end. Emails are NOT sent: the Resend key is removed
// before the email module loads, so links are only printed. Checks: a new student's sign-in
// claim says "not verified"; the waiting screen sees a valid link; "Changer d'email" refuses a
// taken address, moves the account and drops the old links; a valid link verifies (claim says
// verified, a second use is invalid); an expired link is refused; resend / change refused once
// verified.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { randomUUID } from "node:crypto";

import { generateToken, hashToken } from "@/lib/auth/tokens";
import { prisma } from "@/lib/prisma";
import { claimSessionAtSignIn, isActiveSession } from "@/server/active-session";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

// The email module reads the key when it loads: removed first, then loaded (links only printed)
delete process.env.RESEND_API_KEY;
type Account = typeof import("@/server/account");
let account: Account;

let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const RUN = Date.now();
const emailOf = (tag: string) => `verify-check-${tag}-${RUN}@tachyqcm.test`;
const created: string[] = [];

async function tempUser(tag: string, verified = false): Promise<string> {
  const user = await prisma.user.create({
    data: { email: emailOf(tag), name: `Verify check ${tag}`, role: "USER", emailVerified: verified ? new Date() : null },
    select: { id: true },
  });
  created.push(user.id);
  return user.id;
}

/** A link the test knows (the services only ever email the raw token). */
async function link(email: string, expiresInMs: number): Promise<string> {
  const token = generateToken();
  await prisma.verificationToken.create({
    data: { identifier: email, token: hashToken(token), expires: new Date(Date.now() + expiresInMs) },
  });
  return token;
}

async function main() {
  account = await import("@/server/account");
  const student = await tempUser("student");
  await tempUser("other", true);

  console.log("Sign-in and waiting screen");
  const claim = await claimSessionAtSignIn(student, randomUUID(), "check");
  expect("sign-in claim: not verified", claim?.verified === false);
  expect("waiting screen: no link yet", (await account.getVerificationStatus(student))?.link === "none");
  expect("first email 'sent' (printed without a key in development)", await account.startEmailVerification(emailOf("student"), "/alger/subscription"));
  const status = await account.getVerificationStatus(student);
  expect("waiting screen: link valid, email shown", status?.link === "valid" && status.email === emailOf("student"));
  expect("resend within a minute refused", (await account.resendEmailVerification(student)) === "too_soon");

  console.log("Changer d'email");
  expect("taken address refused", (await account.changeUnverifiedEmail(student, emailOf("other"))) === "taken");
  expect("same address refused", (await account.changeUnverifiedEmail(student, emailOf("student"))) === "same");
  const oldLink = await link(emailOf("student"), 60_000);
  expect("new address accepted", (await account.changeUnverifiedEmail(student, emailOf("student2"))) === "sent");
  const moved = await prisma.user.findUnique({ where: { id: student }, select: { email: true } });
  expect("account moved to the new address", moved?.email === emailOf("student2"));
  expect("old address's link no longer works", (await account.verifyEmailToken(oldLink)) === "invalid");

  console.log("Clicking the link");
  const expired = await link(emailOf("student2"), -1000);
  expect("expired link refused", (await account.verifyEmailToken(expired)) === "expired");
  const valid = await link(emailOf("student2"), 60_000);
  expect("valid link verifies", (await account.verifyEmailToken(valid)) === "verified");
  expect("same link opened again: still verified", (await account.verifyEmailToken(valid)) === "verified");
  expect("isEmailVerified (read by the jwt refresh)", await account.isEmailVerified(student));
  const again = await claimSessionAtSignIn(student, randomUUID(), "check");
  expect("next sign-in claim: verified", again?.verified === true);
  expect("resend once verified: already_verified", (await account.resendEmailVerification(student)) === "already_verified");
  expect("change once verified: refused", (await account.changeUnverifiedEmail(student, emailOf("student3"))) === "already_verified");

  console.log("Google sign-in on an unconfirmed account (auth audit)");
  const squatter = await tempUser("squat");
  await prisma.user.update({ where: { id: squatter }, data: { passwordHash: "$2b$12$attackerhashattackerhashattackerhashattackerhashat" } });
  const squatSid = randomUUID();
  await claimSessionAtSignIn(squatter, squatSid, "attacker");
  await link(emailOf("squat"), 60_000);
  await prisma.passwordResetToken.create({
    data: { userId: squatter, tokenHash: hashToken(generateToken()), expiresAt: new Date(Date.now() + 60_000) },
  });
  expect("password dropped (address in capitals)", await account.dropUnprovenCredentials(emailOf("squat").toUpperCase()));
  const after = await prisma.user.findUnique({
    where: { id: squatter },
    select: { passwordHash: true, activeSessionId: true, _count: { select: { passwordResetTokens: true } } },
  });
  expect("password hash cleared", after?.passwordHash === null);
  expect("attacker's session released", after?.activeSessionId === null);
  expect("attacker's old session no longer active", !(await isActiveSession({ id: squatter, role: "USER", sessionId: squatSid })));
  expect("reset links deleted", after?._count.passwordResetTokens === 0);
  expect("confirmation links deleted", (await prisma.verificationToken.count({ where: { identifier: emailOf("squat") } })) === 0);
  expect("second call drops nothing", !(await account.dropUnprovenCredentials(emailOf("squat"))));

  const owner = await tempUser("owner", true);
  await prisma.user.update({ where: { id: owner }, data: { passwordHash: "$2b$12$ownerhashownerhashownerhashownerhashownerhashownerh" } });
  expect("confirmed account: nothing dropped", !(await account.dropUnprovenCredentials(emailOf("owner"))));
  expect("confirmed account keeps its password", (await prisma.user.findUnique({ where: { id: owner }, select: { passwordHash: true } }))?.passwordHash !== null);
  await tempUser("nopass");
  expect("account without a password: nothing dropped", !(await account.dropUnprovenCredentials(emailOf("nopass"))));
  expect("unknown address: nothing dropped", !(await account.dropUnprovenCredentials(emailOf("nobody"))));
}

async function run() {
  try {
    await main();
  } finally {
    const emails = ["student", "student2", "student3", "other", "squat", "owner", "nopass"].map(emailOf);
    await prisma.verificationToken.deleteMany({ where: { identifier: { in: emails } } });
    await prisma.user.deleteMany({ where: { id: { in: created } } });
    await prisma.$disconnect();
  }
  if (failures > 0) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll email verification checks passed");
}

void run();
