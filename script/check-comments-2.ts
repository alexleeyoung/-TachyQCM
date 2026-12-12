// Comments part 2 checks (reporting and moderation): npm run comments-2:check
//
// Calls the real services against the seeded dev branch (dev branch only). Temporary students,
// an admin and sub admins with their own sessions; one seeded Alger 3A question is lent to a
// temporary sub admin (its author restored at the end). Every account, session, comment, alert
// and audit row made here is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { AUTO_HIDE_ALERTS, REPEAT_ERROR, commentStateFromParams } from "@/lib/comments/moderation";
import { listComments, postComment, reportComment, voteComment } from "@/server/comments";
import {
  banCommenter,
  deleteCommentByStaff,
  getCommentDetail,
  getCommentTabCounts,
  hideComment,
  keepComment,
  listCommentQueue,
} from "@/server/comments-moderation";
import type { Actor } from "@/server/admin/questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-comments-2";
let failures = 0;
const commentIds: string[] = [];
let lent: { id: string; createdById: string | null } | null = null;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refused(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

async function tempUser(name: string, role: "USER" | "ADMIN" | "SUB_ADMIN" = "USER") {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date(), role },
    select: { id: true, role: true },
  });
}

/** A practice session holding `questionIds`, all answered (so corrected). */
async function session(userId: string, facultyYearId: string, questionIds: string[]) {
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId, facultyYearId, source: "ADMIN_GRANT", startsAt: new Date(now - 86_400_000), expiresAt: new Date(now + 300 * 86_400_000) },
  });
  const s = await prisma.studySession.create({
    data: {
      userId,
      facultyYearId,
      name: PREFIX,
      mode: "BY_QCM",
      questionsCount: questionIds.length,
      startedAt: new Date(),
      questions: {
        create: questionIds.map((questionId, i) => ({ questionId, position: i + 1, answeredAt: new Date(), selectedOptions: ["A"], isCorrect: false })),
      },
    },
    select: { id: true },
  });
  return s.id;
}

async function state(id: string) {
  return prisma.questionComment.findUniqueOrThrow({
    where: { id },
    select: { hiddenAt: true, hiddenById: true, hiddenReason: true, deletedAt: true, reportCount: true },
  });
}

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  const oran = await prisma.faculty.findUniqueOrThrow({ where: { slug: "oran" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const questions = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: null, exam: { module: { facultyYearId: year.id } } },
    select: { id: true, createdById: true },
    take: 2,
  });
  if (questions.length < 2) throw new Error("Need 2 published Alger 3A questions");
  const [q1, q2] = questions as [(typeof questions)[0], (typeof questions)[0]];

  const author = await tempUser("author");
  const reporters = await Promise.all(Array.from({ length: AUTO_HIDE_ALERTS }, (_, i) => tempUser(`r${i}`)));
  const admin = await tempUser("admin", "ADMIN");
  const sub = await tempUser("sub", "SUB_ADMIN");
  const subOran = await tempUser("suboran", "SUB_ADMIN");
  await prisma.staffFaculty.createMany({ data: [{ userId: sub.id, facultyId: alger.id }, { userId: subOran.id, facultyId: oran.id }] });

  // q2 belongs to the temporary sub admin for the duration of the check
  lent = { id: q2.id, createdById: q2.createdById };
  await prisma.question.update({ where: { id: q2.id }, data: { createdById: sub.id } });

  const ids = [q1.id, q2.id];
  const sAuthor = await session(author.id, year.id, ids);
  const sReporters = await Promise.all(reporters.map((r) => session(r.id, year.id, ids)));
  const sAdmin = await session(admin.id, year.id, ids);

  const savedMode = process.env.COMMENTS_ACCESS;
  process.env.COMMENTS_ACCESS = "all";

  const post = async (questionId: string, body: string) => {
    const r = await postComment(author.id, { sessionId: sAuthor, questionId, body });
    if (!r.ok) throw new Error(`post failed: ${r.reason}`);
    commentIds.push(r.comment.id);
    return r.comment.id;
  };
  const listFor = async (userId: string, sessionId: string, questionId: string) => {
    const page = await listComments(userId, { sessionId, questionId, sort: "recent", cursor: null });
    if (!page.ok) throw new Error(`list failed: ${page.reason}`);
    return page;
  };
  const adminActor: Actor = { id: admin.id, role: "ADMIN" };
  const subActor: Actor = { id: sub.id, role: "SUB_ADMIN" };
  const subOranActor: Actor = { id: subOran.id, role: "SUB_ADMIN" };

  console.log("Alerts and auto-hide");
  const c1 = await post(q1.id, "La réponse B est la bonne, voir le cours.");
  const own = await reportComment(author.id, { sessionId: sAuthor, commentId: c1, reason: "SPAM", message: null });
  expect("reporting one's own comment → refused", !own.ok && own.reason === "own-report");
  const first = await reportComment(reporters[0]!.id, { sessionId: sReporters[0]!, commentId: c1, reason: "INSULT", message: "Pas gentil" });
  const again = await reportComment(reporters[0]!.id, { sessionId: sReporters[0]!, commentId: c1, reason: "SPAM", message: null });
  expect("one alert per student", first.ok && again.ok && again.already && (await prisma.commentReport.count({ where: { commentId: c1 } })) === 1);
  const seenByReporter = await listFor(reporters[0]!.id, sReporters[0]!, q1.id);
  expect("reportedByMe for the reporter", seenByReporter.comments.find((c) => c.id === c1)?.reportedByMe === true);
  for (let i = 1; i < AUTO_HIDE_ALERTS - 1; i++) await reportComment(reporters[i]!.id, { sessionId: sReporters[i]!, commentId: c1, reason: "INSULT", message: null });
  expect(`still visible at ${AUTO_HIDE_ALERTS - 1} alerts`, (await state(c1)).hiddenAt === null);
  const last = AUTO_HIDE_ALERTS - 1;
  const fifth = await reportComment(reporters[last]!.id, { sessionId: sReporters[last]!, commentId: c1, reason: "SPAM", message: null });
  const s1 = await state(c1);
  expect(`hidden at ${AUTO_HIDE_ALERTS} alerts, without staff`, fifth.ok && fifth.hidden && s1.hiddenAt !== null && s1.hiddenById === null && s1.reportCount === AUTO_HIDE_ALERTS);
  const others = await listFor(reporters[0]!.id, sReporters[0]!, q1.id);
  expect("hidden for other students (list and total)", !others.comments.some((c) => c.id === c1) && others.total === 0);
  const mine = await listFor(author.id, sAuthor, q1.id);
  expect("its author still sees it as pending", mine.comments.find((c) => c.id === c1)?.status === "pending");
  const voteHidden = await voteComment(reporters[0]!.id, { sessionId: sReporters[0]!, commentId: c1, voted: true });
  expect("no vote on a hidden comment", !voteHidden.ok);

  const c2 = await post(q1.id, "Autre avis : la C est aussi défendable.");
  const staffAlert = await reportComment(admin.id, { sessionId: sAdmin, commentId: c2, reason: "WRONG_INFO", message: null });
  expect("one alert from staff hides at once", staffAlert.ok && staffAlert.hidden && (await state(c2)).hiddenAt !== null);

  console.log("Inbox");
  const counts = await getCommentTabCounts(alger.id);
  expect("tab counts include both comments", counts.reported >= 2 && counts.hidden >= 2, JSON.stringify(counts));
  const queue = await listCommentQueue(alger.id, "reported", commentStateFromParams({}));
  const queued = queue.items.find((i) => i.id === c1);
  expect("reported tab lists the comment with its alerts", queued !== undefined && queued.reportCount === AUTO_HIDE_ALERTS, JSON.stringify(queued));
  const detail = await getCommentDetail(alger.id, c1);
  expect("detail: alerts, question and correction", detail !== null && detail.alerts.length === AUTO_HIDE_ALERTS && detail.question.values.options.some((o) => o.isCorrect));
  expect("detail of an Alger comment from Oran → null", (await getCommentDetail(oran.id, c1)) === null);

  console.log("Keep, hide, delete");
  const kept = await keepComment(adminActor, alger.id, c1);
  const s2 = await state(c1);
  expect("Garder: shown again, alerts rejected", kept.alerts === AUTO_HIDE_ALERTS && s2.hiddenAt === null && s2.reportCount === 0);
  expect("alerts marked REJECTED", (await prisma.commentReport.count({ where: { commentId: c1, status: "REJECTED" } })) === AUTO_HIDE_ALERTS);
  expect("Garder twice → refused", (await refused(keepComment(adminActor, alger.id, c1))) !== null);
  const back = await listFor(reporters[0]!.id, sReporters[0]!, q1.id);
  expect("kept comment visible again", back.comments.some((c) => c.id === c1));

  await hideComment(adminActor, alger.id, c1, "SPOILER");
  const s3 = await state(c1);
  expect("Masquer: hidden by the admin with the reason", s3.hiddenById === admin.id && s3.hiddenReason === "SPOILER");
  const removedView = (await listFor(author.id, sAuthor, q1.id)).comments.find((c) => c.id === c1);
  expect("author reads it was removed with the reason", removedView?.status === "removed" && removedView.removedReason === "SPOILER");
  const editRemoved = await postComment(author.id, { sessionId: sAuthor, questionId: q1.id, body: "Nouveau commentaire sans rapport." });
  if (editRemoved.ok) commentIds.push(editRemoved.comment.id);
  expect("author can still post other comments", editRemoved.ok);

  await deleteCommentByStaff(adminActor, alger.id, c2, "WRONG_INFO");
  const s4 = await state(c2);
  expect("Supprimer: soft-deleted, reason kept, alert accepted", s4.deletedAt !== null && s4.hiddenReason === "WRONG_INFO" && (await prisma.commentReport.count({ where: { commentId: c2, status: "ACCEPTED" } })) === 1);
  expect("removed comment shown to its author", (await listFor(author.id, sAuthor, q1.id)).comments.find((c) => c.id === c2)?.status === "removed");

  console.log("Scope");
  const c3 = await post(q2.id, "Commentaire sur une question du sous-admin.");
  expect("sub admin refused on another author's question", (await refused(hideComment(subActor, alger.id, c1, "SPAM"))) !== null);
  expect("sub admin of Oran refused in Alger", (await refused(hideComment(subOranActor, alger.id, c3, "SPAM"))) !== null);
  expect("admin refused with another faculty's id", (await refused(hideComment(adminActor, oran.id, c3, "SPAM"))) !== null);
  await reportComment(reporters[0]!.id, { sessionId: sReporters[0]!, commentId: c3, reason: "SPAM", message: null });
  const subCounts = await getCommentTabCounts(alger.id, { ownerId: sub.id });
  expect("sub admin counts: own questions only", subCounts.reported === 1, JSON.stringify(subCounts));
  const subQueue = await listCommentQueue(alger.id, "reported", commentStateFromParams({}), { ownerId: sub.id });
  expect("sub admin queue: own questions only", subQueue.items.length === 1 && subQueue.items[0]?.id === c3);
  expect("sub admin may hide on their own question", (await refused(hideComment(subActor, alger.id, c3, "SPAM"))) === null);
  expect("sub admin can't ban", (await refused(banCommenter(subActor, alger.id, c3, "7d"))) !== null);

  console.log("Ban and repeat spam");
  const ban = await banCommenter(adminActor, alger.id, c1, "7d");
  expect("ban 7 days", ban.bannedUntil !== null && new Date(ban.bannedUntil).getTime() > Date.now() + 6 * 86_400_000);
  const banned = await postComment(author.id, { sessionId: sAuthor, questionId: q1.id, body: "Je réessaie de commenter." });
  expect("banned student can't post", !banned.ok && banned.reason === "banned");
  const page = await listFor(author.id, sAuthor, q1.id);
  expect("banned student can read (bannedUntil in the page)", page.bannedUntil !== null);
  const otherComment = await postComment(reporters[1]!.id, { sessionId: sReporters[1]!, questionId: q1.id, body: "Un avis d'un autre étudiant." });
  if (otherComment.ok) commentIds.push(otherComment.comment.id);
  const vote = otherComment.ok ? await voteComment(author.id, { sessionId: sAuthor, commentId: otherComment.comment.id, voted: true }) : null;
  expect("banned student can still vote", vote?.ok === true);
  const staffComment = await postComment(admin.id, { sessionId: sAdmin, questionId: q1.id, body: "Précision de l'équipe sur cette question." });
  if (staffComment.ok) commentIds.push(staffComment.comment.id);
  expect("staff can't be banned", staffComment.ok && (await refused(banCommenter(adminActor, alger.id, staffComment.comment.id, "7d"))) !== null);
  const lift = await banCommenter(adminActor, alger.id, c1, null);
  expect("ban lifted", lift.bannedUntil === null);

  const body = "Exactement le même texte collé plusieurs fois.";
  const r1 = await postComment(author.id, { sessionId: sAuthor, questionId: q1.id, body });
  const r2 = await postComment(author.id, { sessionId: sAuthor, questionId: q2.id, body });
  const r3 = await postComment(author.id, { sessionId: sAuthor, questionId: q1.id, body });
  for (const r of [r1, r2, r3]) if (r.ok) commentIds.push(r.comment.id);
  expect("same body twice in an hour → allowed", r1.ok && r2.ok);
  expect("third time → refused", !r3.ok && r3.reason === "invalid-body" && r3.error === REPEAT_ERROR);

  console.log("Audit");
  const audits = await prisma.auditLog.findMany({ where: { entityType: "comment", entityId: { in: commentIds } }, select: { facultyId: true, after: true } });
  const kinds = audits.map((a) => (a.after as { moderation?: string } | null)?.moderation);
  expect("one audit row per decision", ["kept", "hidden", "deleted", "banned", "unbanned"].every((k) => kinds.includes(k)), kinds.join(","));
  expect("every audit row carries the faculty", audits.length > 0 && audits.every((a) => a.facultyId === alger.id));

  process.env.COMMENTS_ACCESS = savedMode;
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    if (lent) await prisma.question.update({ where: { id: lent.id }, data: { createdById: lent.createdById } });
    const users = await prisma.user.findMany({ where: { email: { startsWith: `${PREFIX}-` } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.auditLog.deleteMany({ where: { OR: [{ entityType: "comment", entityId: { in: commentIds } }, { actorId: { in: ids } }] } });
    // Comments, alerts and votes go with the users (cascade)
    await prisma.studySession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const left = await prisma.questionComment.count({ where: { id: { in: commentIds } } });
    console.log(`\nCleaned up ${ids.length} temporary accounts (${left} comments left).`);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll comment moderation checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
