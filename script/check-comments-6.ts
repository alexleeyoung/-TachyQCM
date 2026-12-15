// Comments part 6 checks (names, pictures and public profiles): npm run comments-6:check
//
// Calls the real services against the seeded dev branch (dev branch only). Two temporary published
// QCS in an Alger 3A exam, a temporary admin, an Alger sub admin, an Oran sub admin, an author, a
// visitor corrected on the first question only and an Oran-only student. Everything made here is
// deleted at the end. Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { isHandle } from "@/lib/profile/rules";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { listComments, postComment, postReply } from "@/server/comments";
import { hideComment } from "@/server/comments-moderation";
import {
  countReportedProfiles,
  getProfileCard,
  getProfilePage,
  listReportedProfiles,
  moderateProfile,
  removeAvatar,
  reportProfile,
  updateProfile,
  uploadAvatar,
  UPLOADS_DISABLED,
  type Viewer,
} from "@/server/profiles";
import { isPublicStorageConfigured } from "@/lib/r2";
import { getStaffCounts } from "@/server/staff";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-comments-6";
let failures = 0;
const questionIds: string[] = [];

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function rejects(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
}

async function tempUser(name: string, role: "USER" | "ADMIN" | "SUB_ADMIN" = "USER", fullName = `Check ${name}`) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: fullName, emailVerified: new Date(), role },
    select: { id: true, role: true },
  });
}

async function subscribe(userId: string, facultyYearId: string) {
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId, facultyYearId, source: "ADMIN_GRANT", startsAt: new Date(now - 86_400_000), expiresAt: new Date(now + 300 * 86_400_000) },
  });
}

async function session(userId: string, facultyYearId: string, qids: string[]) {
  const s = await prisma.studySession.create({
    data: {
      userId,
      facultyYearId,
      name: PREFIX,
      mode: "BY_QCM",
      questionsCount: qids.length,
      startedAt: new Date(),
      questions: { create: qids.map((questionId, i) => ({ questionId, position: i + 1, answeredAt: new Date(), selectedOptions: ["A"], isCorrect: true })) },
    },
    select: { id: true },
  });
  return s.id;
}

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true, slug: true } });
  const oran = await prisma.faculty.findUniqueOrThrow({ where: { slug: "oran" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const oranYear = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: oran.id, modules: { some: { exams: { some: { questions: { some: { status: "PUBLISHED" } } } } } } }, select: { id: true } });
  const oranQuestion = await prisma.question.findFirstOrThrow({ where: { status: "PUBLISHED", exam: { module: { facultyYearId: oranYear.id } } }, select: { id: true } });
  const exam = await prisma.exam.findFirstOrThrow({
    where: { module: { facultyYearId: year.id }, questions: { some: { status: "PUBLISHED" } } },
    select: { id: true, moduleId: true },
  });
  const course = await prisma.course.findFirstOrThrow({ where: { moduleId: exam.moduleId }, select: { id: true } });

  const admin = await tempUser("admin", "ADMIN");
  const subAlger = await tempUser("sub-alger", "SUB_ADMIN");
  const subOran = await tempUser("sub-oran", "SUB_ADMIN");
  await prisma.staffFaculty.createMany({ data: [{ userId: subAlger.id, facultyId: alger.id }, { userId: subOran.id, facultyId: oran.id }] });

  for (const n of [1, 2]) {
    const q = await prisma.question.create({
      data: {
        examId: exam.id,
        courseId: course.id,
        questionType: "QCS",
        position: 9990 + n,
        statement: `Question temporaire ${n} de vérification des profils (partie 6).`,
        status: "PUBLISHED",
        createdById: admin.id,
        options: { create: [{ label: "A", text: "Proposition A", isCorrect: true }, { label: "B", text: "Proposition B", isCorrect: false }] },
      },
      select: { id: true },
    });
    questionIds.push(q.id);
  }
  const [q1, q2] = questionIds as [string, string];

  const author = await tempUser("author", "USER", "Amine Benali");
  const visitor = await tempUser("visitor");
  const oranOnly = await tempUser("oran-only");
  await subscribe(author.id, year.id);
  await subscribe(visitor.id, year.id);
  await subscribe(oranOnly.id, oranYear.id);
  const authorSid = await session(author.id, year.id, [q1, q2]);
  const visitorSid = await session(visitor.id, year.id, [q1]);

  const v = (u: { id: string; role: string }): Viewer => ({ id: u.id, role: u.role as Viewer["role"] });
  const savedMode = process.env.COMMENTS_ACCESS;
  process.env.COMMENTS_ACCESS = "all";

  console.log("Identity and handle");
  const c1 = await postComment(author.id, { sessionId: authorSid, questionId: q1, body: "Mon commentaire sur la première question." });
  const c2 = await postComment(author.id, { sessionId: authorSid, questionId: q2, body: "Mon commentaire sur la deuxième question." });
  if (!c1.ok || !c2.ok) throw new Error("post failed");
  const handle = (await prisma.user.findUniqueOrThrow({ where: { id: author.id }, select: { handle: true } })).handle;
  expect("posting gives a handle", !!handle && isHandle(handle), String(handle));
  expect("the handle is neither the id nor the email", !!handle && !handle.includes(author.id) && !handle.includes("check-comments"));
  expect("the handle uses the first name only", !!handle && handle.startsWith("amine-") && !handle.includes("benali"));
  const list = await listComments(visitor.id, { sessionId: visitorSid, questionId: q1, sort: "top", cursor: null });
  const payloadAuthor = list.ok ? list.comments.find((c) => c.id === c1.comment.id)?.author : undefined;
  expect("comment payload carries handle, name and initials", payloadAuthor?.handle === handle && payloadAuthor?.name === "Amine Benali" && payloadAuthor.initials === "AB");
  expect("no Google photo, no upload → initials", payloadAuthor?.avatarUrl === null);
  expect("no user id or email in the payload", !JSON.stringify(list).includes(author.id) && !JSON.stringify(list).includes("@tachyqcm.test"));
  await prisma.user.update({ where: { id: author.id }, data: { image: "https://lh3.googleusercontent.test/photo.jpg" } });
  let card = await getProfileCard(v(visitor), alger.id, handle!);
  expect("the Google photo shows when there is no upload", card?.avatarUrl === "https://lh3.googleusercontent.test/photo.jpg");
  await removeAvatar(author.id, "none");
  card = await getProfileCard(v(visitor), alger.id, handle!);
  expect("'Supprimer la photo' hides the Google photo too", card?.avatarUrl === null);
  await removeAvatar(author.id, "google");
  if (!isPublicStorageConfigured()) {
    const up = await uploadAvatar(author.id, new Uint8Array([1, 2, 3]));
    expect("upload refused with the reason without the public bucket", !up.ok && up.error === UPLOADS_DISABLED);
  }

  console.log("Profile page (no spoilers)");
  await prisma.questionComment.create({ data: { questionId: oranQuestion.id, userId: author.id, body: "Commentaire à Oran qui ne doit pas apparaître." } });
  const reply = await postReply(author.id, { sessionId: authorSid, parentId: c1.comment.id, body: "Une réponse à moi-même sur la question 1." });
  expect("reply posted", reply.ok);
  let page = await getProfilePage(v(visitor), alger.id, handle!, "recent");
  const items = page?.firstPage.items ?? [];
  const onQ1 = items.find((i) => i.id === c1.comment.id);
  const onQ2 = items.find((i) => i.id === c2.comment.id);
  expect("visitor sees the profile", page !== null && page.name === "Amine Benali");
  expect("only this faculty's comments (Oran left out)", items.length === 3 && !items.some((i) => i.body?.includes("Oran")), String(items.length));
  expect("text shown on a question the visitor was corrected on", onQ1?.body === "Mon commentaire sur la première question." && onQ1.href !== null);
  expect("no text and no link on an uncorrected question", onQ2 !== undefined && onQ2.body === null && onQ2.href === null && onQ2.examLabel.length > 0);
  expect("numbers count this faculty only", page?.stats.comments === 3, String(page?.stats.comments));
  const own = await getProfilePage(v(author), alger.id, handle!, "recent");
  expect("the owner reads every text", own?.firstPage.items.every((i) => i.body !== null) === true && own.mine);
  // Cross-faculty part 1: an Oran subscription opens the same level in Alger, so its holder may open
  // Alger profiles; a student without any running subscription still can't
  const oranVisits = (await getAccessibleFacultyYearIds(oranOnly.id, alger.id)).length > 0;
  expect(
    "an Oran student opens an Alger profile only through a visit",
    ((await getProfilePage(v(oranOnly), alger.id, handle!, "top")) !== null) === oranVisits,
  );
  const nobody = await tempUser("no-access");
  expect("a student without subscription can't open an Alger profile", (await getProfilePage(v(nobody), alger.id, handle!, "top")) === null);
  expect("unknown handle → null", (await getProfilePage(v(visitor), alger.id, "personne-zzzzzz", "top")) === null);

  await hideComment({ id: admin.id, role: "ADMIN" }, alger.id, c1.comment.id, "SPAM");
  page = await getProfilePage(v(visitor), alger.id, handle!, "recent");
  expect("a hidden comment is not listed for others", !page?.firstPage.items.some((i) => i.id === c1.comment.id));
  const ownAfter = await getProfilePage(v(author), alger.id, handle!, "recent");
  expect("the owner sees it as Masqué", ownAfter?.firstPage.items.find((i) => i.id === c1.comment.id)?.hidden === true);

  console.log("Settings");
  const now = new Date();
  const refused = await updateProfile(author.id, { displayName: "Équipe TachyQCM", bio: "", showFullName: true }, now);
  expect("a team-looking name is refused", !refused.ok);
  const linkBio = await updateProfile(author.id, { displayName: "Amine Benali", bio: "Mon site www.exemple.dz", showFullName: true }, now);
  expect("a bio with a link is refused", !linkBio.ok);
  const renamed = await updateProfile(author.id, { displayName: "Mina Test", bio: "Externe passionnée de cardio\nseconde ligne", showFullName: true }, now);
  expect("rename + bio saved", renamed.ok && renamed.profile.displayName === "Mina Test" && renamed.profile.renameAt !== null);
  const again = await updateProfile(author.id, { displayName: "Autre Nom", bio: "", showFullName: true }, new Date(now.getTime() + 86_400_000));
  expect("a second rename within 30 days is refused", !again.ok);
  const later = await updateProfile(author.id, { displayName: "Mina Test", bio: "Externe passionnée de cardio", showFullName: false }, new Date(now.getTime() + 86_400_000));
  expect("same name + switch off is allowed", later.ok);
  card = await getProfileCard(v(visitor), alger.id, handle!);
  expect("full name off → 'Mina T.'", card?.name === "Mina T.", card?.name);
  expect("card shows the bio's first line", card?.bioLine === "Externe passionnée de cardio");

  console.log("Reports and moderation");
  const badge = async (u: { id: string; role: string }) => (await getStaffCounts(u.id, u.role as Viewer["role"])).commentsByFaculty.alger ?? 0;
  const [adminBefore, subBefore, oranBefore] = [await badge(admin), await badge(subAlger), await badge(subOran)];
  const r1 = await reportProfile(v(visitor), alger.id, { handle: handle!, reason: "NAME", message: null });
  const r2 = await reportProfile(v(visitor), alger.id, { handle: handle!, reason: "BIO", message: null });
  const r3 = await reportProfile(v(author), alger.id, { handle: handle!, reason: "NAME", message: null });
  expect("one open report per student", r1.ok && !r1.already && r2.ok && r2.already);
  expect("one's own profile can't be reported", !r3.ok && r3.reason === "own");
  expect("Profils tab counts it", (await countReportedProfiles(alger.id)) >= 1 && (await listReportedProfiles(alger.id)).some((p) => p.handle === handle));
  expect("the reported profile counts once in the Commentaires badge (admin, Alger sub admin)", (await badge(admin)) === adminBefore + 1 && (await badge(subAlger)) === subBefore + 1);
  expect("not in an Oran sub admin's badge", (await badge(subOran)) === oranBefore);
  expect("an Oran sub admin can't moderate in Alger", await rejects(() => moderateProfile(v(subOran), alger.id, handle!, "name")));
  expect("staff profiles can't be moderated", await rejects(async () => {
    const h = await prisma.user.update({ where: { id: subOran.id }, data: { handle: `staff-${Date.now().toString(36)}` }, select: { handle: true } });
    await moderateProfile(v(admin), alger.id, h.handle!, "bio");
  }));
  const reset = await moderateProfile(v(subAlger), alger.id, handle!, "name");
  const after = await prisma.user.findUniqueOrThrow({ where: { id: author.id }, select: { displayName: true, displayNameChangedAt: true } });
  expect("Réinitialiser le nom → 'Étudiant TachyQCM' and locked", after.displayName === "Étudiant TachyQCM" && after.displayNameChangedAt !== null && reset.closed === 1);
  expect("the badge drops once handled", (await badge(admin)) === adminBefore);
  const report = await prisma.profileReport.findFirstOrThrow({ where: { profileUserId: author.id }, select: { status: true, handledById: true } });
  expect("the report is closed as accepted", report.status === "ACCEPTED" && report.handledById === subAlger.id);
  const audit = await prisma.auditLog.findFirst({ where: { entityType: "user", entityId: author.id, actorId: subAlger.id }, select: { after: true, facultyId: true } });
  expect("audited on the user, without faculty", (audit?.after as { profileModeration?: string } | null)?.profileModeration === "name" && audit?.facultyId === null);
  const renameAfterReset = await updateProfile(author.id, { displayName: "Encore Moi", bio: "", showFullName: true });
  expect("the student can't rename for 30 days after a reset", !renameAfterReset.ok);
  await moderateProfile(v(admin), alger.id, handle!, "bio");
  expect("Effacer la bio", (await prisma.user.findUniqueOrThrow({ where: { id: author.id }, select: { bio: true } })).bio === null);
  expect("clearing an empty bio again is refused", await rejects(() => moderateProfile(v(admin), alger.id, handle!, "bio")));
  expect("'Garder' with no open report is refused", await rejects(() => moderateProfile(v(admin), alger.id, handle!, "keep")));

  console.log("Deleted account");
  await prisma.user.delete({ where: { id: author.id } });
  expect("a deleted account's profile is a 404", (await getProfilePage(v(visitor), alger.id, handle!, "top")) === null);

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
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { entityId: { in: [...ids, ...questionIds] } }] } });
    await prisma.notification.deleteMany({ where: { questionId: { in: questionIds } } });
    await prisma.questionComment.deleteMany({ where: { questionId: { in: questionIds }, parentId: { not: null } } });
    await prisma.questionComment.deleteMany({ where: { questionId: { in: questionIds } } });
    await prisma.studySession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const left = await prisma.user.count({ where: { email: { startsWith: `${PREFIX}-` } } });
    console.log(`\nCleaned up ${ids.length} temporary accounts and ${questionIds.length} temporary questions (${left} accounts left).`);
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll comments part 6 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
