// Comments part 4 checks (notifications, discussion page, "Mes commentaires", reputation):
// npm run comments-4:check
//
// Calls the real services against the seeded dev branch (dev branch only). Temporary students and
// an admin with their own practice sessions on two seeded Alger 3A questions. Every account,
// session, comment, notification and audit row made here is deleted at the end (cascade).
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { listComments, postComment, postReply, voteComment } from "@/server/comments";
import { hideComment, pinComment } from "@/server/comments-moderation";
import { getDiscussion, listMyComments } from "@/server/discussion";
import { listNotifications, markRead, setNotificationKind, unreadCount } from "@/server/notifications";
import type { Actor } from "@/server/admin/questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-comments-4";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempUser(name: string, role: "USER" | "ADMIN" = "USER") {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date(), role },
    select: { id: true },
  });
}

/** A practice session holding `questionIds`; answered (corrected) unless `answered` is false. */
async function session(userId: string, facultyYearId: string, questionIds: string[], answered = true) {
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
        create: questionIds.map((questionId, i) => ({
          questionId,
          position: i + 1,
          ...(answered ? { answeredAt: new Date(), selectedOptions: ["A"], isCorrect: false } : {}),
        })),
      },
    },
    select: { id: true },
  });
  return s.id;
}

const rowsOf = (userId: string, commentId: string, kind?: string) =>
  prisma.notification.findMany({
    where: { userId, commentId, ...(kind ? { kind: kind as never } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, actorId: true, actorCount: true, readAt: true, updatedAt: true },
  });

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  const oran = await prisma.faculty.findUniqueOrThrow({ where: { slug: "oran" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const found = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: null, questionType: "QCS", exam: { module: { facultyYearId: year.id } } },
    select: { id: true },
    take: 2,
  });
  if (found.length < 2) throw new Error("Need 2 published QCS questions in Alger 3A");
  const [q1, q2] = found as [{ id: string }, { id: string }];

  const a = await tempUser("a");
  const voters = await Promise.all(["b", "c", "d", "e", "f"].map((n) => tempUser(n)));
  const [b, c, d, e, f] = voters as [{ id: string }, { id: string }, { id: string }, { id: string }, { id: string }];
  const late = await tempUser("late");
  const admin = await tempUser("admin", "ADMIN");

  const both = [q1.id, q2.id];
  const sA = await session(a.id, year.id, both);
  const s = new Map<string, string>();
  for (const v of voters) s.set(v.id, await session(v.id, year.id, both));
  const sLate = await session(late.id, year.id, both, false);
  const sAdmin = await session(admin.id, year.id, both);
  const sid = (id: string) => s.get(id)!;

  const savedMode = process.env.COMMENTS_ACCESS;
  process.env.COMMENTS_ACCESS = "all";

  const comment = async (userId: string, sessionId: string, questionId: string, body: string) => {
    const r = await postComment(userId, { sessionId, questionId, body });
    if (!r.ok) throw new Error(`post failed: ${r.reason}`);
    return r.comment;
  };
  const reply = async (userId: string, sessionId: string, parentId: string, body: string) => {
    const r = await postReply(userId, { sessionId, parentId, body });
    if (!r.ok) throw new Error(`reply failed: ${r.reason}`);
    return r.comment;
  };
  const vote = async (userId: string, commentId: string, voted = true) => {
    const r = await voteComment(userId, { sessionId: sid(userId), commentId, voted });
    if (!r.ok) throw new Error(`vote failed: ${r.reason}`);
  };

  console.log("Votes");
  const c1 = await comment(a.id, sA, q1.id, "La B, car la C concerne l'adulte.");
  await vote(b.id, c1.id);
  let rows = await rowsOf(a.id, c1.id, "COMMENT_UPVOTE");
  expect("a vote notifies the author", rows.length === 1 && rows[0]!.actorId === b.id && rows[0]!.actorCount === 1);
  expect("the voter isn't notified", (await prisma.notification.count({ where: { userId: b.id } })) === 0);
  const firstAt = rows[0]!.updatedAt;
  await new Promise((r) => setTimeout(r, 20));
  await vote(c.id, c1.id);
  rows = await rowsOf(a.id, c1.id, "COMMENT_UPVOTE");
  expect("an unread notification is merged", rows.length === 1 && rows[0]!.actorCount === 2 && rows[0]!.actorId === c.id);
  expect("merged one moves to the top", rows[0]!.updatedAt > firstAt);
  await vote(b.id, c1.id, false);
  await vote(b.id, c1.id, true);
  rows = await rowsOf(a.id, c1.id, "COMMENT_UPVOTE");
  expect("vote removed and re-added notifies once", rows.length === 1 && rows[0]!.actorCount === 2);
  expect("removing a vote keeps the notification", rows.length === 1);
  await vote(d.id, c1.id);
  await vote(e.id, c1.id);
  await vote(f.id, c1.id);
  const bell = await listNotifications(a.id);
  const upvote = bell.items.find((n) => n.kind === "COMMENT_UPVOTE");
  expect("5 voters while unread → one line « et 4 autres »", upvote?.text === "Check f et 4 autres ont trouvé ton commentaire utile", upvote?.text);
  expect("the line links to the discussion page on the comment", upvote?.href === `/alger/questions/${q1.id}/discussion?comment=${c1.id}`);

  console.log("Read, then new votes");
  expect("unread count", (await unreadCount(a.id)) === 1);
  const left = await markRead(a.id, "all");
  expect("Tout marquer comme lu", left === 0);
  await vote(b.id, c1.id, false);
  await vote(b.id, c1.id, true);
  rows = await rowsOf(a.id, c1.id, "COMMENT_UPVOTE");
  expect("re-vote within 24 h after reading doesn't notify again", rows.length === 1);
  const c1b = await comment(a.id, sA, q2.id, "Deuxième commentaire sur une autre question.");
  await vote(b.id, c1b.id);
  await markRead(a.id, "all");
  await vote(c.id, c1b.id);
  rows = await rowsOf(a.id, c1b.id, "COMMENT_UPVOTE");
  expect("a read one followed by a new vote gives a new row", rows.length === 2 && rows[0]!.readAt !== null && rows[1]!.readAt === null && rows[1]!.actorCount === 1);

  console.log("Replies");
  await markRead(a.id, "all");
  const r1 = await reply(b.id, sid(b.id), c1.id, "D'accord, et la D alors ?");
  rows = await rowsOf(a.id, c1.id, "COMMENT_REPLY");
  expect("a reply notifies the comment's author", rows.length === 1 && rows[0]!.actorId === b.id);
  const r2 = await reply(c.id, sid(c.id), r1.id, "@Check b. La D est un piège classique.");
  rows = await rowsOf(a.id, c1.id, "COMMENT_REPLY");
  expect("every reply reaches the author (merged while unread)", rows.length === 1 && rows[0]!.actorCount === 2 && rows[0]!.actorId === c.id);
  const thread = await rowsOf(b.id, c1.id, "THREAD_REPLY");
  expect("an earlier replier is told « a aussi répondu »", thread.length === 1 && thread[0]!.actorId === c.id);
  expect("the replier isn't notified of their own reply", (await rowsOf(c.id, c1.id)).length === 0);
  const bellAfter = await listNotifications(a.id);
  expect("the reply is quoted in the bell", bellAfter.items.find((n) => n.kind === "COMMENT_REPLY")?.excerpt?.startsWith("@Check b.") === true);
  await reply(a.id, sA, c1.id, "Merci à vous deux.");
  expect("the author replying under their own comment isn't notified", (await rowsOf(a.id, c1.id, "COMMENT_REPLY"))[0]!.actorCount === 2);
  await reply(admin.id, sAdmin, c1.id, "Réponse de l'équipe : la B est juste.");
  const team = await rowsOf(a.id, c1.id, "TEAM_REPLY");
  expect("a team reply has its own kind", team.length === 1);
  expect("team kinds never name the staff member", (await listNotifications(a.id)).items.find((n) => n.kind === "TEAM_REPLY")?.text.startsWith("L'équipe TachyQCM") === true);

  console.log("Kinds turned off");
  await setNotificationKind(a.id, "COMMENT_UPVOTE", false);
  const c2 = await comment(a.id, sA, q2.id, "Troisième commentaire, votes coupés.");
  await vote(b.id, c2.id);
  expect("no notification of a kind turned off", (await rowsOf(a.id, c2.id)).length === 0);
  await setNotificationKind(a.id, "COMMENT_UPVOTE", true);
  await vote(c.id, c2.id);
  expect("back on → notified again", (await rowsOf(a.id, c2.id, "COMMENT_UPVOTE")).length === 1);
  const bBefore = await rowsOf(b.id, c1.id, "THREAD_REPLY");
  await setNotificationKind(b.id, "THREAD_REPLY", false);
  await reply(d.id, sid(d.id), c1.id, "Encore une réponse dans la discussion.");
  const bThread = await rowsOf(b.id, c1.id, "THREAD_REPLY");
  expect(
    "« a aussi répondu » can be turned off",
    bThread.length === bBefore.length && bThread[0]!.actorCount === bBefore[0]!.actorCount && bThread[0]!.actorId !== d.id,
  );

  console.log("Team actions");
  const adminActor: Actor = { id: admin.id, role: "ADMIN" };
  await pinComment(adminActor, alger.id, c1.id);
  expect("pin notifies the author", (await rowsOf(a.id, c1.id, "COMMENT_PINNED")).length === 1);
  await hideComment(adminActor, alger.id, r2.id, "SPAM");
  const removed = await listNotifications(c.id);
  expect("removal notifies the author with the reason", removed.items.some((n) => n.kind === "COMMENT_REMOVED" && n.text.endsWith("Spam ou publicité")));

  console.log("Discussion page");
  const ok = await getDiscussion(a.id, alger.id, q1.id);
  expect("corrected student → the page, with the correction", ok.status === "ok" && ok.data.question.correction !== null && ok.data.sessionId === sA);
  const notYet = await getDiscussion(late.id, alger.id, q1.id);
  expect("never before the correction", notYet.status === "not-corrected");
  const elsewhere = await getDiscussion(a.id, oran.id, q1.id);
  expect("another faculty's URL → not found", elsewhere.status === "not-found");
  process.env.COMMENTS_ACCESS = "beta";
  const beta = await getDiscussion(a.id, alger.id, q1.id);
  expect("comments off for the account → refused", beta.status === "disabled");
  process.env.COMMENTS_ACCESS = "all";
  const focused = await listComments(e.id, { sessionId: sid(e.id), questionId: q1.id, sort: "top", cursor: null, focusId: r1.id });
  expect("focus on a reply puts its thread first", focused.ok && focused.focus?.rootId === c1.id && focused.focus.replyId === r1.id && focused.comments[0]?.id === c1.id);

  console.log("Reputation and Mes commentaires");
  await prisma.questionComment.update({ where: { id: c2.id }, data: { upCount: 9 } });
  const page = await listComments(b.id, { sessionId: sid(b.id), questionId: q1.id, sort: "top", cursor: null });
  const ups = (await prisma.questionComment.aggregate({ where: { userId: a.id, deletedAt: null, hiddenAt: null }, _sum: { upCount: true } }))._sum.upCount ?? 0;
  const tag = page.ok ? page.comments.find((x) => x.id === c1.id)?.reputation : undefined;
  expect(`reputation from the ▲ received (${ups})`, ups >= 50 ? tag === "Contributeur confirmé" : ups >= 10 ? tag === "Contributeur" : tag === null, String(tag));
  const mine = await listMyComments(a.id, "alger", alger.id);
  expect("Mes commentaires lists own comments and replies", mine.total === 4 && mine.ups === ups && mine.comments.some((x) => x.id === c1.id && x.pinned));
  const mineOran = await listMyComments(a.id, "oran", oran.id);
  expect("only this faculty's comments", mineOran.total === 0);
  const removedMine = await listMyComments(c.id, "alger", alger.id);
  expect("a removed comment stays listed for its author", removedMine.comments.some((x) => x.id === r2.id && x.status === "removed"));

  process.env.COMMENTS_ACCESS = savedMode;
}

main()
  .catch((err) => {
    failures++;
    console.error("✘ check crashed:", err);
  })
  .finally(async () => {
    const users = await prisma.user.findMany({ where: { email: { startsWith: `${PREFIX}-` } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    // Comments, votes and notifications go with the users (cascade)
    await prisma.studySession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const left = await prisma.notification.count({ where: { user: { email: { startsWith: `${PREFIX}-` } } } });
    console.log(`\nCleaned up ${ids.length} temporary accounts (${left} notifications left).`);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll comments part 4 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
