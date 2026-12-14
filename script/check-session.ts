// One device at a time checks: npm run session:check
//
// Calls the real services against the dev branch (refused anywhere else, like the demo seed)
// with temporary accounts, deleted at the end: login A claims the account; login B is pending;
// cancelling B leaves A valid; B continuing replaces A (A's writing actions are refused);
// logout of a replaced session frees nothing, of the current one frees the account; password
// reset frees it; two simultaneous logins on a free account → exactly one claims it; two
// simultaneous takeovers → exactly one session is valid at the end; a staff account logged
// in twice is never pending nor replaced; a deleted account's token reads as "gone" and every
// row read of the page shells answers null instead of throwing.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { randomUUID } from "node:crypto";

import { generateToken, hashToken } from "@/lib/auth/tokens";
import { statusAfterClaim } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getPasswordStatus, getVerificationStatus, resetPassword } from "@/server/account";
import {
  accountExists,
  claimSessionAtSignIn,
  getActiveSessionInfo,
  getSessionState,
  isActiveSession,
  releaseSession,
  takeOverSession,
} from "@/server/active-session";
import { getShellData } from "@/server/dashboard";
import { getNotificationSettings } from "@/server/notifications";
import { findMyProfile } from "@/server/profiles";
import { getStaffUser } from "@/server/staff";
import { loadStaffAccess } from "@/server/staff-faculties";
import { loadYearModules } from "@/server/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const RUN = Date.now();
const created: string[] = [];

async function tempUser(role: "USER" | "SUB_ADMIN", tag: string): Promise<string> {
  const user = await prisma.user.create({
    data: { email: `session-check-${tag}-${RUN}@tachyqcm.test`, name: `Session check ${tag}`, role },
    select: { id: true },
  });
  created.push(user.id);
  return user.id;
}

/** What the jwt callback does at sign-in: a new sid, the claim, then the token status. */
async function login(userId: string, label: string) {
  const sid = randomUUID();
  const claim = await claimSessionAtSignIn(userId, sid, label);
  if (!claim) throw new Error("user gone");
  return { id: userId, role: claim.role, sessionId: sid, status: statusAfterClaim(claim.role, claim.claimed) };
}

async function checkStudentFlow() {
  console.log("Student: claim, pending, cancel, takeover, logout");
  const id = await tempUser("USER", "student");

  const a = await login(id, "Android – Chrome");
  expect("login A on a free account is active", a.status === "active");
  expect("A holds the account", await isActiveSession(a));
  const info = await getActiveSessionInfo(id);
  expect("the confirm screen gets A's label and date", info?.label === "Android – Chrome" && info.since instanceof Date);

  const b = await login(id, "Windows – Firefox");
  expect("login B while A holds it is pending", b.status === "pending");
  expect("B doesn't hold the account", !(await isActiveSession(b)));

  // "Annuler": B's token is dropped, nothing written
  await releaseSession(b.id, b.sessionId);
  expect("cancelling B leaves A valid", await isActiveSession(a));

  const b2 = await login(id, "Windows – Firefox");
  expect("B logs in again: pending", b2.status === "pending");
  expect("B continues: takeover written", await takeOverSession(id, b2.sessionId, "Windows – Firefox"));
  expect("B now holds the account", await isActiveSession(b2));
  expect("A is replaced: its writing actions are refused", !(await isActiveSession(a)));

  await releaseSession(a.id, a.sessionId);
  expect("logout of replaced A frees nothing", await isActiveSession(b2));

  await releaseSession(b2.id, b2.sessionId);
  const freed = await prisma.user.findUniqueOrThrow({ where: { id }, select: { activeSessionId: true, activeSessionLabel: true } });
  expect("logout of B frees the account", freed.activeSessionId === null && freed.activeSessionLabel === null);
  const c = await login(id, "iPhone – Safari");
  expect("the next login is not asked anything", c.status === "active");
}

async function checkPasswordReset() {
  console.log("Password reset");
  const id = await tempUser("USER", "reset");
  const a = await login(id, "Android – Chrome");
  const token = generateToken();
  await prisma.passwordResetToken.create({
    data: { userId: id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
  });
  const { status } = await resetPassword(token, "nouveau-mdp-1");
  expect("reset succeeds", status === "valid", status);
  expect("reset logs the holding device out", !(await isActiveSession(a)));
  const b = await login(id, "Windows – Chrome");
  expect("after a reset, the next login is active at once", b.status === "active");
}

async function checkRaces() {
  console.log("Simultaneous logins and takeovers");
  const id = await tempUser("USER", "race");
  const logins = await Promise.all([login(id, "Race 1"), login(id, "Race 2")]);
  const active = logins.filter((l) => l.status === "active");
  expect("two logins on a free account: exactly one claims it", active.length === 1, `${active.length} active`);

  const [p1, p2] = await Promise.all([login(id, "Race 3"), login(id, "Race 4")]);
  await Promise.all([takeOverSession(id, p1.sessionId, "Race 3"), takeOverSession(id, p2.sessionId, "Race 4")]);
  const valid = (await Promise.all([...logins, p1, p2].map((s) => isActiveSession(s)))).filter(Boolean).length;
  expect("two simultaneous takeovers: exactly one session is valid", valid === 1, `${valid} valid`);
}

async function checkStaff() {
  console.log("Staff (decision S2)");
  const id = await tempUser("SUB_ADMIN", "staff");
  const [a, b] = [await login(id, "PC 1"), await login(id, "PC 2")];
  expect("staff logged in twice: neither is pending", a.status === "active" && b.status === "active");
  expect("both staff sessions stay valid", (await isActiveSession(a)) && (await isActiveSession(b)));
  const row = await prisma.user.findUniqueOrThrow({ where: { id }, select: { activeSessionId: true } });
  expect("staff never claim the account", row.activeSessionId === null);
  expect("a takeover is never written for staff", !(await takeOverSession(id, a.sessionId, "PC 1")));
}

/**
 * A token whose account was deleted: every read a page makes of the user row answers "gone"
 * (null) instead of throwing, so the page signs the token out (accountGone).
 */
async function checkDeletedAccount() {
  console.log("Deleted account");
  const faculty = await prisma.faculty.findFirstOrThrow({ select: { id: true } });
  const studentId = await tempUser("USER", "deleted-student");
  const staffId = await tempUser("SUB_ADMIN", "deleted-staff");
  const a = await login(studentId, "Android – Chrome");
  expect("before: the student's session is active", (await getSessionState(a)) === "active");
  expect("before: the account exists", await accountExists(studentId));
  expect("before: shell data loads", (await getShellData(studentId, faculty.id, loadYearModules)) !== null);

  await prisma.user.deleteMany({ where: { id: { in: [studentId, staffId] } } });
  expect("after: the student's session is gone (not replaced)", (await getSessionState(a)) === "gone");
  expect("after: accountExists is false", !(await accountExists(studentId)));
  expect("after: shell data is null", (await getShellData(studentId, faculty.id, loadYearModules)) === null);
  expect("after: settings reads are null", (await findMyProfile(studentId)) === null && (await getNotificationSettings(studentId)) === null && (await getPasswordStatus(studentId)) === null);
  expect("after: the waiting screen read is null", (await getVerificationStatus(studentId)) === null);
  expect("after: staff access is null", (await loadStaffAccess(staffId)) === null);
  expect("after: staff menu data is null", (await getStaffUser(staffId)) === null);
}

async function main() {
  try {
    await checkStudentFlow();
    await checkPasswordReset();
    await checkRaces();
    await checkStaff();
    await checkDeletedAccount();
  } finally {
    // Reset tokens cascade with the users
    await prisma.user.deleteMany({ where: { id: { in: created } } });
    const left = await prisma.user.count({ where: { email: { contains: `-${RUN}@tachyqcm.test` } } });
    expect("temporary accounts deleted", left === 0);
  }
  console.log(failures === 0 ? "\nAll session checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().finally(() => prisma.$disconnect());
