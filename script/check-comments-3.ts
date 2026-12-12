// Comments part 3 checks (replies, team badges, pinned comment, "avant la correction"):
// npm run comments-3:check
//
// Calls the real services against the seeded dev branch (dev branch only). Temporary students,
// an admin and sub admins with their own sessions; one seeded Alger 3A question is lent to a
// temporary sub admin and its correct options are swapped once (both restored at the end, with
// its dates). Every account, session, comment and audit row made here is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import { deleteComment, listComments, listReplies, postComment, postReply, voteComment } from "@/server/comments";
import { hideComment, keepComment, pinComment, unpinComment } from "@/server/comments-moderation";
import * as questions from "@/server/admin/questions";
import type { Actor } from "@/server/admin/questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-comments-3";
let failures = 0;
let lent: {
  id: string;
  createdById: string | null;
  updatedById: string | null;
  updatedAt: Date;
  correctionChangedAt: Date | null;
  options: { label: string; text: string; isCorrect: boolean }[];
} | null = null;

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

const replyCount = async (id: string) => (await prisma.questionComment.findUniqueOrThrow({ where: { id }, select: { replyCount: true } })).replyCount;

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
  const b = await tempUser("b");
  const late = await tempUser("late");
  const outsider = await tempUser("outsider");
  const admin = await tempUser("admin", "ADMIN");
  const sub = await tempUser("sub", "SUB_ADMIN");
  const subOran = await tempUser("suboran", "SUB_ADMIN");
  await prisma.staffFaculty.createMany({ data: [{ userId: sub.id, facultyId: alger.id }, { userId: subOran.id, facultyId: oran.id }] });

  // q1 belongs to the temporary sub admin for the duration of the check
  const original = await prisma.question.findUniqueOrThrow({
    where: { id: q1.id },
    select: { createdById: true, updatedById: true, updatedAt: true, correctionChangedAt: true, options: { select: { label: true, text: true, isCorrect: true } } },
  });
  lent = { id: q1.id, ...original };
  await prisma.question.update({ where: { id: q1.id }, data: { createdById: sub.id, correctionChangedAt: null } });

  const both = [q1.id, q2.id];
  const sA = await session(a.id, year.id, both);
  const sB = await session(b.id, year.id, both);
  const sLate = await session(late.id, year.id, both, false);
  const sOutsider = await session(outsider.id, year.id, [q2.id]);
  const sAdmin = await session(admin.id, year.id, both);
  const sSub = await session(sub.id, year.id, both);
  const sSubOran = await session(subOran.id, year.id, both);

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
  const list = async (userId: string, sessionId: string, questionId: string, sort: "top" | "recent" = "top") => {
    const page = await listComments(userId, { sessionId, questionId, sort, cursor: null });
    if (!page.ok) throw new Error(`list failed: ${page.reason}`);
    return page;
  };
  const replies = async (userId: string, sessionId: string, parentId: string) => {
    const page = await listReplies(userId, { sessionId, parentId, cursor: null });
    if (!page.ok) throw new Error(`replies failed: ${page.reason}`);
    return page.replies;
  };
  const adminActor: Actor = { id: admin.id, role: "ADMIN" };
  const subActor: Actor = { id: sub.id, role: "SUB_ADMIN" };

  console.log("Replies");
  const c1 = await comment(a.id, sA, q1.id, "Pourquoi la B et pas la C ?");
  const r1 = await reply(b.id, sB, c1.id, "Parce que la C concerne l'adulte, voir le cours.");
  expect("a student replies to another student's comment", r1.parentId === c1.id && (await replyCount(c1.id)) === 1);
  const r2 = await reply(a.id, sA, r1.id, "@Check b. Merci, c'est plus clair.");
  expect("a reply to a reply attaches to the same parent", r2.parentId === c1.id && (await replyCount(c1.id)) === 2);
  const deep = await prisma.$queryRaw<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM question_comments r JOIN question_comments p ON p.id = r.parent_id WHERE p.parent_id IS NOT NULL`;
  expect("no second level anywhere", deep[0]?.n === 0);
  const notCorrected = await postReply(late.id, { sessionId: sLate, parentId: c1.id, body: "Je n'ai pas encore répondu." });
  expect("a student not yet corrected → refused", !notCorrected.ok && notCorrected.reason === "not-corrected");
  const noAccess = await postReply(outsider.id, { sessionId: sOutsider, parentId: c1.id, body: "Question absente de ma session." });
  expect("a student without the question → refused", !noAccess.ok && noAccess.reason === "not-found");
  const noList = await listReplies(late.id, { sessionId: sLate, parentId: c1.id, cursor: null });
  expect("replies not readable before the correction", !noList.ok && noList.reason === "not-corrected");
  const thread = await replies(b.id, sB, c1.id);
  expect("replies listed oldest first", thread.map((r) => r.id).join() === [r1.id, r2.id].join());
  const top = await list(b.id, sB, q1.id);
  expect("replies stay out of the top-level list", top.comments.every((c) => c.parentId === null) && top.comments.some((c) => c.id === c1.id));
  expect("total counts comments and replies", top.total === 3, String(top.total));
  const vote = await voteComment(a.id, { sessionId: sA, commentId: r1.id, voted: true });
  expect("a reply can be voted", vote.ok && vote.upCount === 1);

  console.log("Counters");
  const del = await deleteComment(a.id, { sessionId: sA, commentId: r2.id });
  expect("deleting a reply updates the parent's count", del.ok && !del.placeholder && (await replyCount(c1.id)) === 1);
  await hideComment(adminActor, alger.id, r1.id, "SPAM");
  expect("hiding a reply updates the parent's count", (await replyCount(c1.id)) === 0);
  await keepComment(adminActor, alger.id, r1.id);
  expect("showing it again restores the count", (await replyCount(c1.id)) === 1);

  console.log("Badges");
  const fromAdmin = await reply(admin.id, sAdmin, c1.id, "Réponse officielle de l'équipe.");
  const fromSub = await reply(sub.id, sSub, c1.id, "Je confirme, j'ai saisi cette question.");
  const fromSubOran = await reply(subOran.id, sSubOran, c1.id, "Avis d'un sous-admin d'Oran.");
  expect("admin → Équipe TachyQCM", fromAdmin.badges.team && !fromAdmin.badges.questionAuthor);
  expect("sub admin of the faculty and author → both badges", fromSub.badges.team && fromSub.badges.questionAuthor);
  expect("sub admin of another faculty → no team badge", !fromSubOran.badges.team && !fromSubOran.badges.questionAuthor);
  expect("student → no badge", !r1.badges.team && !r1.badges.questionAuthor && !c1.badges.team);
  const seenByB = await replies(b.id, sB, c1.id);
  expect("badges as other students read them", seenByB.find((r) => r.id === fromSub.id)?.badges.team === true && seenByB.find((r) => r.id === fromSubOran.id)?.badges.team === false);

  console.log("Pinned comment");
  const c2 = await comment(b.id, sB, q1.id, "Moyen mnémotechnique : B comme bébé.");
  await voteComment(a.id, { sessionId: sA, commentId: c2.id, voted: true });
  await pinComment(adminActor, alger.id, c1.id);
  const pinnedList = await list(b.id, sB, q1.id, "top");
  expect("pinned comment first whatever the votes", pinnedList.comments[0]?.id === c1.id && pinnedList.comments[0]?.pinned === true);
  expect("pinned comment listed once", pinnedList.comments.filter((c) => c.id === c1.id).length === 1);
  const recentList = await list(b.id, sB, q1.id, "recent");
  expect("pinned comment first in Récents too", recentList.comments[0]?.id === c1.id);
  const replaced = await pinComment(adminActor, alger.id, c2.id);
  const pinnedCount = await prisma.questionComment.count({ where: { questionId: q1.id, pinnedAt: { not: null } } });
  expect("pinning another one unpins the first", replaced.replacedId === c1.id && pinnedCount === 1);
  expect("a reply can't be pinned", (await refused(pinComment(adminActor, alger.id, r1.id))) !== null);
  const onQ2 = await comment(a.id, sA, q2.id, "Commentaire sur une question d'un autre auteur.");
  expect("sub admin can't pin on another author's question", (await refused(pinComment(subActor, alger.id, onQ2.id))) !== null);
  expect("sub admin pins on their own question", (await refused(pinComment(subActor, alger.id, c1.id))) === null);
  expect("admin refused with another faculty's id", (await refused(pinComment(adminActor, oran.id, c1.id))) !== null);
  await unpinComment(subActor, alger.id, c1.id);
  expect("unpin", (await prisma.questionComment.count({ where: { questionId: q1.id, pinnedAt: { not: null } } })) === 0);
  const pinAudits = await prisma.auditLog.findMany({ where: { entityType: "comment", actorId: { in: [admin.id, sub.id] } }, select: { after: true, facultyId: true } });
  const moves = pinAudits.map((x) => (x.after as { moderation?: string } | null)?.moderation);
  expect("audit rows on pin and unpin, with the faculty", moves.filter((m) => m === "pinned").length === 3 && moves.includes("unpinned") && pinAudits.every((x) => x.facultyId === alger.id));

  console.log("Deleted parent");
  const gone = await deleteComment(a.id, { sessionId: sA, commentId: c1.id });
  expect("deleting a comment with replies → placeholder", gone.ok && gone.placeholder);
  const afterDelete = await list(b.id, sB, q1.id);
  const placeholder = afterDelete.comments.find((c) => c.id === c1.id);
  expect("placeholder: no text, no author", placeholder?.status === "deleted" && placeholder.body === "" && placeholder.author.name === "");
  expect("its replies stay", (await replies(b.id, sB, c1.id)).length === 4);
  const toGone = await postReply(b.id, { sessionId: sB, parentId: c1.id, body: "Je réponds quand même." });
  expect("no reply to a deleted comment", !toGone.ok && toGone.reason === "parent-gone");
  const alone = await comment(b.id, sB, q1.id, "Commentaire sans réponse.");
  const aloneGone = await deleteComment(b.id, { sessionId: sB, commentId: alone.id });
  const afterAlone = await list(a.id, sA, q1.id);
  expect("without replies it disappears", aloneGone.ok && !aloneGone.placeholder && !afterAlone.comments.some((c) => c.id === alone.id));

  console.log("Avant la correction");
  const loaded = await questions.getQuestionForEdit(adminActor, alger.id, q1.id);
  if (!loaded?.question) throw new Error("question not loadable");
  const values = loaded.question.values;
  // QCS: the first wrong option becomes the only correct one
  const firstWrong = values.options.findIndex((o) => !o.isCorrect);
  const swapped = values.options.map((o, i) => ({ ...o, isCorrect: i === firstWrong }));
  const saved = await questions.updateQuestion(adminActor, alger.id, q1.id, questionFieldsSchema.parse({ ...values, options: swapped }), new Date(loaded.question.updatedAt), true);
  expect("correction change saved", saved.ok);
  const changedAt = (await prisma.question.findUniqueOrThrow({ where: { id: q1.id }, select: { correctionChangedAt: true } })).correctionChangedAt;
  expect("correctionChangedAt set", changedAt !== null);
  await new Promise((r) => setTimeout(r, 20));
  const fresh = await comment(b.id, sB, q1.id, "Commentaire écrit après la modification.");
  const tagged = await list(a.id, sA, q1.id, "recent");
  expect("older comment tagged", tagged.comments.find((c) => c.id === c2.id)?.beforeCorrection === changedAt?.toISOString());
  expect("newer comment not tagged", tagged.comments.find((c) => c.id === fresh.id)?.beforeCorrection === null);
  const taggedReply = (await replies(a.id, sA, c1.id)).find((r) => r.id === r1.id);
  expect("older reply tagged", taggedReply?.beforeCorrection !== null);
  if (saved.ok) {
    const back = await questions.updateQuestion(adminActor, alger.id, q1.id, questionFieldsSchema.parse(values), new Date(saved.updatedAt), true);
    expect("correction restored", back.ok);
  }

  process.env.COMMENTS_ACCESS = savedMode;
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    const users = await prisma.user.findMany({ where: { email: { startsWith: `${PREFIX}-` } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    if (lent) {
      // Options rewritten whole by the editor: put the original ones back, then the dates and author
      await prisma.option.deleteMany({ where: { questionId: lent.id } });
      await prisma.option.createMany({ data: lent.options.map((o) => ({ questionId: lent!.id, ...o })) });
      await prisma.question.update({
        where: { id: lent.id },
        data: { createdById: lent.createdById, updatedById: lent.updatedById, updatedAt: lent.updatedAt, correctionChangedAt: lent.correctionChangedAt },
      });
    }
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    // Comments, replies, alerts and votes go with the users (cascade)
    await prisma.studySession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const left = await prisma.questionComment.count({ where: { user: { email: { startsWith: `${PREFIX}-` } } } });
    console.log(`\nCleaned up ${ids.length} temporary accounts (${left} comments left).`);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll comments part 3 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
