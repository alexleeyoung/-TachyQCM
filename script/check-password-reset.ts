// Password reset and change checks: npm run password-reset:check
//
// Calls the real services against the dev branch (refused anywhere else, like the demo seed)
// with temporary accounts, deleted at the end. Emails are NOT sent: the Resend key is removed
// before the email module loads. Checks: a new request leaves one live link and kills the
// earlier ones; expired / used links refused; a reset sets the password, frees the account and
// drops the other links; unknown email does nothing; Google-only accounts get no reset link but
// can ask a setup link from the settings; the settings change refuses a wrong current password,
// keeps the active session and drops pending links.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import bcrypt from "bcryptjs";

import { generateToken, hashToken } from "@/lib/auth/tokens";
import { prisma } from "@/lib/prisma";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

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
const emailOf = (tag: string) => `reset-check-${tag}-${RUN}@tachyqcm.test`;
const created: string[] = [];

async function tempUser(tag: string, password: string | null): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: emailOf(tag),
      name: `Reset check ${tag}`,
      role: "USER",
      emailVerified: new Date(),
      passwordHash: password ? await bcrypt.hash(password, 4) : null,
      activeSessionId: "sid-check",
      activeSessionAt: new Date(),
    },
    select: { id: true },
  });
  created.push(user.id);
  return user.id;
}

/** A link the test knows (the services only ever email the raw token). */
async function link(userId: string, expiresInMs: number): Promise<string> {
  const token = generateToken();
  await prisma.passwordResetToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + expiresInMs) },
  });
  return token;
}

const liveLinks = (userId: string) => prisma.passwordResetToken.count({ where: { userId, usedAt: null } });

async function passwordIs(userId: string, password: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  return user?.passwordHash != null && (await bcrypt.compare(password, user.passwordHash));
}

async function checkReset() {
  console.log("Forgot password");
  const id = await tempUser("student", "ancien-mdp1");
  const known = await link(id, 60_000);
  await account.requestPasswordReset(emailOf("student"));
  expect("request leaves exactly one live link", (await liveLinks(id)) === 1);
  expect("earlier link no longer works", (await account.getResetTokenStatus(known)) === "invalid");
  await account.requestPasswordReset(emailOf("student"));
  expect("a second request still leaves one live link", (await liveLinks(id)) === 1);
  await account.requestPasswordReset(emailOf("nobody"));
  expect("unknown email: nothing created", (await prisma.passwordResetToken.count({ where: { userId: { in: created } } })) === 1);

  console.log("Reset");
  const expired = await link(id, -1000);
  expect("expired link refused", (await account.resetPassword(expired, "nouveau-mdp2")).status === "expired");
  await prisma.passwordResetToken.deleteMany({ where: { userId: id } });
  const valid = await link(id, 60_000);
  const other = await link(id, 60_000);
  const done = await account.resetPassword(valid, "nouveau-mdp2");
  expect("valid link resets and returns the email", done.status === "valid" && done.email === emailOf("student"), done.status);
  expect("new password set", await passwordIs(id, "nouveau-mdp2"));
  const user = await prisma.user.findUnique({ where: { id }, select: { activeSessionId: true } });
  expect("account freed (holding device logged out)", user?.activeSessionId === null);
  expect("used link refused", (await account.resetPassword(valid, "encore-mdp3")).status === "used");
  expect("other unused link dropped", (await account.getResetTokenStatus(other)) === "invalid");
  expect("password unchanged by the refused attempts", await passwordIs(id, "nouveau-mdp2"));
}

async function checkGoogle() {
  console.log("Google-only account");
  const id = await tempUser("google", null);
  await account.requestPasswordReset(emailOf("google"));
  expect("forgot password: no link (Google email instead)", (await liveLinks(id)) === 0);
  const status = await account.getPasswordStatus(id);
  expect("settings: no password", status?.hasPassword === false);
  expect("settings: setup link sent", (await account.requestPasswordSetup(id)) === "sent");
  expect("setup leaves one live link", (await liveLinks(id)) === 1);
  expect("change refused without a password", (await account.changePassword(id, "x", "nouveau-mdp2")) === "no-password");
}

async function checkChange() {
  console.log("Change in the settings");
  const id = await tempUser("change", "ancien-mdp1");
  expect("setup refused when a password exists", (await account.requestPasswordSetup(id)) === "has-password");
  const pending = await link(id, 60_000);
  expect("wrong current password refused", (await account.changePassword(id, "faux-mdp1", "nouveau-mdp2")) === "wrong-current");
  expect("password unchanged after the refusal", await passwordIs(id, "ancien-mdp1"));
  expect("right current password changes it", (await account.changePassword(id, "ancien-mdp1", "nouveau-mdp2")) === "ok");
  expect("new password set", await passwordIs(id, "nouveau-mdp2"));
  const user = await prisma.user.findUnique({ where: { id }, select: { activeSessionId: true } });
  expect("stays signed in on this device (P2)", user?.activeSessionId === "sid-check");
  expect("pending reset link dropped", (await account.getResetTokenStatus(pending)) === "invalid");
}

async function main() {
  account = await import("@/server/account");
  await checkReset();
  await checkGoogle();
  await checkChange();
}

async function run() {
  try {
    await main();
  } finally {
    // Tokens cascade with the users
    await prisma.user.deleteMany({ where: { id: { in: created } } });
    await prisma.$disconnect();
  }
  if (failures > 0) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll password reset checks passed");
}

void run();
