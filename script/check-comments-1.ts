// Comments part 1 checks: npm run comments-1:check
//
// Calls the real services against the seeded dev branch (dev branch only). Temporary students
// with their own sessions (rows marked answered directly: no course statistics touched); every
// account, session, comment and vote is deleted at the end (user cascade).
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { COMMENTS_PAGE } from "@/lib/comments/rules";
import { commentsEnabledFor, deleteComment, editComment, listComments, postComment, voteComment } from "@/server/comments";
import { getQuestionBlock } from "@/server/player";
import type { CommentView } from "@/types/comments";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-comments-1";
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempUser(name: string, verified: boolean) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: verified ? new Date() : null },
    select: { id: true, email: true },
  });
}

async function subscribe(userId: string, facultyYearId: string) {
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId, facultyYearId, source: "ADMIN_GRANT", startsAt: new Date(now - 86_400_000), expiresAt: new Date(now + 300 * 86_400_000) },
  });
}

/** A session holding `questionIds`; `answered` positions are marked answered (practice: corrected). */
async function session(userId: string, facultyYearId: string, questionIds: string[], opts: { timing: "PRACTICE" | "EXAM"; answered: number; completed?: boolean }) {
  const s = await prisma.studySession.create({
    data: {
      userId,
      facultyYearId,
      name: `${PREFIX} ${opts.timing}`,
      mode: "BY_QCM",
      timing: opts.timing,
      timeLimitMinutes: opts.timing === "EXAM" ? 600 : null,
      questionsCount: questionIds.length,
      startedAt: new Date(),
      completedAt: opts.completed ? new Date() : null,
      questions: {
        create: questionIds.map((questionId, i) => ({
          questionId,
          position: i + 1,
          answeredAt: i < opts.answered ? new Date() : null,
          selectedOptions: i < opts.answered ? ["A"] : [],
          isCorrect: i < opts.answered ? false : null,
        })),
      },
    },
    select: { id: true },
  });
  return s.id;
}

async function voteRows(commentId: string) {
  return prisma.commentVote.count({ where: { commentId } });
}

async function upCount(commentId: string) {
  return (await prisma.questionComment.findUniqueOrThrow({ where: { id: commentId }, select: { upCount: true } })).upCount;
}

async function allPages(userId: string, sessionId: string, questionId: string, sort: "top" | "recent") {
  const seen: CommentView[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const page = await listComments(userId, { sessionId, questionId, sort, cursor });
    if (!page.ok) throw new Error(`listing failed: ${page.reason}`);
    seen.push(...page.comments);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return seen;
}

async function main() {
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { faculty: { slug: "alger" }, studyYear: { slug: "3a" } }, select: { id: true } });
  const questions = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: null, exam: { module: { facultyYearId: year.id } } },
    select: { id: true },
    take: 3,
  });
  const oran = await prisma.question.findFirstOrThrow({
    where: { status: "PUBLISHED", deletedAt: null, exam: { module: { facultyYear: { faculty: { slug: "oran" } } } } },
    select: { id: true },
  });
  if (questions.length < 3) throw new Error("Need 3 published Alger 3A questions");
  const [q1, q2, q3] = questions.map((q) => q.id) as [string, string, string];

  const a = await tempUser("a", true);
  const b = await tempUser("b", true);
  const unverified = await tempUser("c", false);
  const expired = await tempUser("d", true);
  for (const u of [a, b, unverified]) await subscribe(u.id, year.id);

  // a: q1, q2 corrected, q3 not; b: q1 corrected
  const sa = await session(a.id, year.id, [q1, q2, q3], { timing: "PRACTICE", answered: 2 });
  const sb = await session(b.id, year.id, [q1, q2], { timing: "PRACTICE", answered: 1 });
  const sc = await session(unverified.id, year.id, [q1], { timing: "PRACTICE", answered: 1 });
  const examOpen = await session(a.id, year.id, [q1], { timing: "EXAM", answered: 1 });
  const examDone = await session(a.id, year.id, [q1], { timing: "EXAM", answered: 1, completed: true });
  const sd = await session(expired.id, year.id, [q1], { timing: "PRACTICE", answered: 1 });

  console.log("Beta flag");
  const savedMode = process.env.COMMENTS_ACCESS;
  const savedBeta = process.env.COMMENTS_BETA_EMAILS;
  process.env.COMMENTS_ACCESS = "beta";
  process.env.COMMENTS_BETA_EMAILS = b.email;
  expect("beta: a student not listed can't use comments", !(await commentsEnabledFor(a.id)));
  const refused = await listComments(a.id, { sessionId: sa, questionId: q1, sort: "top", cursor: null });
  expect("beta: listing refused (disabled)", !refused.ok && refused.reason === "disabled");
  const block = await getQuestionBlock(a.id, sa, 1);
  expect("beta: no comment count on the correction", block.ok && block.questions[0]?.correction?.commentCount === null);
  expect("beta: a listed student can", await commentsEnabledFor(b.id));
  process.env.COMMENTS_ACCESS = "all";

  console.log("No spoilers and access");
  const notYet = await listComments(a.id, { sessionId: sa, questionId: q3, sort: "top", cursor: null });
  expect("question not answered yet → refused", !notYet.ok && notYet.reason === "not-corrected");
  const postNotYet = await postComment(a.id, { sessionId: sa, questionId: q3, body: "La réponse est B" });
  expect("posting before the correction → refused", !postNotYet.ok && postNotYet.reason === "not-corrected");
  const exam = await listComments(a.id, { sessionId: examOpen, questionId: q1, sort: "top", cursor: null });
  expect("exam mode before the end → refused", !exam.ok && exam.reason === "not-corrected");
  const examEnd = await listComments(a.id, { sessionId: examDone, questionId: q1, sort: "top", cursor: null });
  expect("exam review after the end → allowed", examEnd.ok);
  const other = await listComments(b.id, { sessionId: sa, questionId: q1, sort: "top", cursor: null });
  expect("another student's session → not found", !other.ok && other.reason === "not-found");
  const otherFaculty = await listComments(a.id, { sessionId: sa, questionId: oran.id, sort: "top", cursor: null });
  expect("question of another faculty (not in the session) → not found", !otherFaculty.ok && otherFaculty.reason === "not-found");
  const locked = await listComments(expired.id, { sessionId: sd, questionId: q1, sort: "top", cursor: null });
  expect("year not accessible anymore → locked", !locked.ok && locked.reason === "locked");

  console.log("Posting");
  for (const body of ["ok", "voir https://x.org", "appelle 0661234567", "TQ-ALG-7K2P-9XWD"]) {
    const bad = await postComment(a.id, { sessionId: sa, questionId: q1, body });
    expect(`refused body: "${body}"`, !bad.ok && bad.reason === "invalid-body");
  }
  const unv = await postComment(unverified.id, { sessionId: sc, questionId: q1, body: "Je pense que c'est la C." });
  expect("unverified email → refused", !unv.ok && unv.reason === "unverified");
  const posted = await postComment(a.id, { sessionId: sa, questionId: q1, body: "  La B est juste : voir le cours de sémiologie.  " });
  expect("post own comment, trimmed", posted.ok && posted.comment.body === "La B est juste : voir le cours de sémiologie." && posted.comment.mine);
  if (!posted.ok) throw new Error("post failed");
  const cid = posted.comment.id;
  expect("payload has no author id or email", !JSON.stringify(posted.comment).includes(a.id) && !JSON.stringify(posted.comment).includes(a.email));
  expect("author shows level 3A", posted.comment.author.level === "3A" && posted.comment.author.name === "Check a");

  const blockAfter = await getQuestionBlock(a.id, sa, 1);
  const count = blockAfter.ok ? blockAfter.questions.find((q) => q.questionId === q1)?.correction?.commentCount : undefined;
  expect("correction carries the comment count", count === 1, String(count));
  expect("an uncorrected question carries no count", blockAfter.ok && blockAfter.questions.find((q) => q.questionId === q3)?.correction === null);

  console.log("Edit and delete");
  const edited = await editComment(a.id, { sessionId: sa, commentId: cid, body: "La B est juste (cours de sémiologie, P2)." });
  expect("edit own comment (any time) → editedAt set", edited.ok && edited.comment.editedAt !== null);
  const editOther = await editComment(b.id, { sessionId: sb, commentId: cid, body: "piraté" });
  expect("edit someone else's → refused", !editOther.ok && editOther.reason === "not-found");
  const deleteOther = await deleteComment(b.id, { sessionId: sb, commentId: cid });
  expect("delete someone else's → refused", !deleteOther.ok);

  console.log("Votes");
  const own = await voteComment(a.id, { sessionId: sa, commentId: cid, voted: true });
  expect("vote on own comment → refused", !own.ok && own.reason === "own-vote");
  await Promise.all([voteComment(b.id, { sessionId: sb, commentId: cid, voted: true }), voteComment(b.id, { sessionId: sb, commentId: cid, voted: true })]);
  expect("double vote counts once", (await upCount(cid)) === 1 && (await voteRows(cid)) === 1);
  const seen = await listComments(b.id, { sessionId: sb, questionId: q1, sort: "top", cursor: null });
  expect("votedByMe for the voter", seen.ok && seen.comments.find((c) => c.id === cid)?.votedByMe === true);
  await voteComment(b.id, { sessionId: sb, commentId: cid, voted: false });
  await voteComment(b.id, { sessionId: sb, commentId: cid, voted: false });
  expect("removing twice → 0, never negative", (await upCount(cid)) === 0 && (await voteRows(cid)) === 0);
  const voteNotYet = await voteComment(b.id, { sessionId: sb, commentId: cid, voted: true });
  expect("vote allowed once corrected (b corrected q1)", voteNotYet.ok && (await upCount(cid)) === 1);

  console.log("Sort and pages");
  const base = Date.now() - 3_600_000;
  await prisma.questionComment.createMany({
    data: Array.from({ length: 23 }, (_, i) => ({
      questionId: q2,
      userId: i % 2 ? a.id : b.id,
      body: `Commentaire de test numéro ${i}`,
      upCount: i % 5, // several ties
      createdAt: new Date(base + (i % 7) * 60_000), // ties on dates too
    })),
  });
  for (const sort of ["top", "recent"] as const) {
    const items = await allPages(a.id, sa, q2, sort);
    const ids = new Set(items.map((c) => c.id));
    expect(`${sort}: every comment once over the pages`, items.length === 23 && ids.size === 23, `${items.length} / ${ids.size}`);
    const ordered = items.every((c, i) => {
      if (i === 0) return true;
      const p = items[i - 1]!;
      if (sort === "top" && p.upCount !== c.upCount) return p.upCount > c.upCount;
      return p.createdAt >= c.createdAt;
    });
    expect(`${sort}: ordered`, ordered);
  }
  const first = await listComments(a.id, { sessionId: sa, questionId: q2, sort: "top", cursor: null });
  expect(`first page has ${COMMENTS_PAGE} and a total of 23`, first.ok && first.comments.length === COMMENTS_PAGE && first.total === 23);
  expect("most voted first", first.ok && first.comments[0]?.upCount === 4);

  console.log("Delete");
  const del = await deleteComment(a.id, { sessionId: sa, commentId: cid });
  expect("delete own comment", del.ok);
  const after = await listComments(a.id, { sessionId: sa, questionId: q1, sort: "top", cursor: null });
  expect("deleted comment gone from the list and the total", after.ok && after.total === 0 && after.comments.length === 0);
  const voteDeleted = await voteComment(b.id, { sessionId: sb, commentId: cid, voted: false });
  expect("vote on a deleted comment → not found", !voteDeleted.ok && voteDeleted.reason === "not-found");

  process.env.COMMENTS_ACCESS = savedMode;
  process.env.COMMENTS_BETA_EMAILS = savedBeta;
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    const users = await prisma.user.findMany({ where: { email: { startsWith: `${PREFIX}-` } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    // Comments and votes go with the users (cascade); sessions too, but their faculty year is Restrict-safe
    await prisma.studySession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const left = await prisma.questionComment.count({ where: { userId: { in: ids } } });
    console.log(`\nCleaned up ${ids.length} temporary accounts (${left} comments left).`);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll comment checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
