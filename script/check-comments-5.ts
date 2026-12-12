// Comments part 5 checks (top comments for the content team): npm run comments-5:check
//
// Calls the real services against the seeded dev branch (dev branch only). A temporary published
// QCS in an Alger 3A exam, a temporary admin (its author), an Alger sub admin and four students
// with practice sessions on it. Everything made here is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { postComment, postReply, voteComment } from "@/server/comments";
import { hideComment, pinComment } from "@/server/comments-moderation";
import { getStaffComments, STAFF_TOP_COMMENTS } from "@/server/admin/question-comments";
import { getQuestionForEdit, type Actor } from "@/server/admin/questions";
import { getReportGroup } from "@/server/admin/reports";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-comments-5";
let failures = 0;
let questionId: string | null = null;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempUser(name: string, role: "USER" | "ADMIN" | "SUB_ADMIN" = "USER") {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date(), role },
    select: { id: true },
  });
}

async function session(userId: string, facultyYearId: string, qid: string) {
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
      questionsCount: 1,
      startedAt: new Date(),
      questions: { create: [{ questionId: qid, position: 1, answeredAt: new Date(), selectedOptions: ["B"], isCorrect: false }] },
    },
    select: { id: true },
  });
  return s.id;
}

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const exam = await prisma.exam.findFirstOrThrow({
    where: { module: { facultyYearId: year.id }, questions: { some: { status: "PUBLISHED" } } },
    select: { id: true, moduleId: true },
  });
  const course = await prisma.course.findFirstOrThrow({ where: { moduleId: exam.moduleId }, select: { id: true } });

  const admin = await tempUser("admin", "ADMIN");
  const sub = await tempUser("sub", "SUB_ADMIN");
  await prisma.staffFaculty.create({ data: { userId: sub.id, facultyId: alger.id } });
  const adminActor: Actor = { id: admin.id, role: "ADMIN" };

  const q = await prisma.question.create({
    data: {
      examId: exam.id,
      courseId: course.id,
      questionType: "QCS",
      position: 9999,
      statement: "Question temporaire de vérification des commentaires (partie 5).",
      status: "PUBLISHED",
      createdById: admin.id,
      options: {
        create: [
          { label: "A", text: "Proposition A", isCorrect: true },
          { label: "B", text: "Proposition B", isCorrect: false },
        ],
      },
    },
    select: { id: true },
  });
  questionId = q.id;

  const names = ["a", "b", "c", "d"] as const;
  const users = new Map<string, { id: string; sid: string }>();
  for (const n of names) {
    const x = await tempUser(n);
    users.set(n, { id: x.id, sid: await session(x.id, year.id, q.id) });
  }
  const u = (n: (typeof names)[number]) => users.get(n)!;

  const savedMode = process.env.COMMENTS_ACCESS;
  process.env.COMMENTS_ACCESS = "all";

  const comment = async (n: (typeof names)[number], body: string) => {
    const r = await postComment(u(n).id, { sessionId: u(n).sid, questionId: q.id, body });
    if (!r.ok) throw new Error(`post failed: ${r.reason}`);
    return r.comment;
  };
  const vote = async (n: (typeof names)[number], commentId: string) => {
    const r = await voteComment(u(n).id, { sessionId: u(n).sid, commentId, voted: true });
    if (!r.ok) throw new Error(`vote failed: ${r.reason}`);
  };

  console.log("Empty question");
  const empty = await getStaffComments(q.id);
  expect("no comment → total 0, empty list", empty.total === 0 && empty.top.length === 0);

  console.log("Top comments");
  const created: { id: string }[] = [];
  for (let i = 0; i < 6; i++) created.push(await comment(names[i % 4]!, `Commentaire numéro ${i + 1} sur cette question.`));
  const [c1, c2, c3] = [created[0]!, created[1]!, created[2]!];
  // c3 is by "c", c2 by "b": nobody votes on their own comment
  await vote("a", c3.id);
  await vote("b", c3.id);
  await vote("d", c2.id);
  await postReply(u("b").id, { sessionId: u("b").sid, parentId: c3.id, body: "Une réponse sous le commentaire 3." });
  let staff = await getStaffComments(q.id);
  const directTotal = await prisma.questionComment.count({ where: { questionId: q.id, deletedAt: null, hiddenAt: null } });
  expect("total = public comments and replies", staff.total === directTotal && staff.total === 7, String(staff.total));
  expect(`at most ${STAFF_TOP_COMMENTS}, top-level only`, staff.top.length === STAFF_TOP_COMMENTS && !staff.top.some((c) => c.body.startsWith("Une réponse")));
  expect("most ▲ first", staff.top[0]?.id === c3.id && staff.top[0].upCount === 2 && staff.top[1]?.id === c2.id);
  expect("reply count and author name", staff.top[0]?.replyCount === 1 && staff.top[0].authorName === "Check c");

  await pinComment(adminActor, alger.id, c1.id);
  staff = await getStaffComments(q.id);
  expect("the pinned comment comes first", staff.top[0]?.id === c1.id && staff.top[0].pinned);

  await hideComment(adminActor, alger.id, c3.id, "SPAM");
  staff = await getStaffComments(q.id);
  // Its reply stays public (the player shows it under the "Commentaire supprimé" placeholder)
  expect("a hidden comment leaves the list and the count", !staff.top.some((c) => c.id === c3.id) && staff.total === 6, String(staff.total));

  console.log("Editor and reports inbox");
  const editor = await getQuestionForEdit(adminActor, alger.id, q.id);
  expect("editor data carries the panel", editor?.question?.comments.total === staff.total && editor.question.comments.top[0]?.id === c1.id);
  const detail = await getReportGroup(alger.id, q.id);
  expect("reports inbox detail carries the panel", detail?.comments.total === staff.total && detail.comments.top.length === staff.top.length);
  expect("a sub admin's inbox doesn't open another author's question", (await getReportGroup(alger.id, q.id, { ownerId: sub.id })) === null);

  process.env.COMMENTS_ACCESS = savedMode;
}

main()
  .catch((err) => {
    failures++;
    console.error("✘ check crashed:", err);
  })
  .finally(async () => {
    const users = await prisma.user.findMany({ where: { email: { startsWith: `${PREFIX}-` } }, select: { id: true } });
    const ids = users.map((x) => x.id);
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, ...(questionId ? [{ entityId: questionId }] : [])] } });
    if (questionId) {
      await prisma.notification.deleteMany({ where: { questionId } });
      await prisma.questionComment.deleteMany({ where: { questionId, parentId: { not: null } } });
      await prisma.questionComment.deleteMany({ where: { questionId } });
    }
    await prisma.studySession.deleteMany({ where: { userId: { in: ids } } });
    if (questionId) await prisma.question.delete({ where: { id: questionId } }); // options cascade
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const left = questionId ? await prisma.question.count({ where: { id: questionId } }) : 0;
    console.log(`\nCleaned up ${ids.length} temporary accounts and the temporary question (${left} left).`);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll comments part 5 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
