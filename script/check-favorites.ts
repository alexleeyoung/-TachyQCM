// Favorites page checks: npm run favorites:check
//
// Calls the real services against the seeded dev branch (dev branch only). Two temporary students
// (one subscribed to Alger 3A), favorites on seeded Alger 3A questions, one on an Oran question,
// and two temporary Alger 3A questions (one turned back to a draft, one soft-deleted).
// Everything made here is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { QUESTION_KINDS } from "@/lib/sessions/filters";
import { createFavoritesSession, getFavoriteDetail, listFavorites, removeFavorite, restoreFavorite } from "@/server/favorites";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "check-favorites";
let failures = 0;
const tempQuestions: string[] = [];

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function tempUser(name: string) {
  return prisma.user.create({
    data: { email: `${PREFIX}-${name}@tachyqcm.test`, name: `Check ${name}`, emailVerified: new Date() },
    select: { id: true },
  });
}

async function tempQuestion(examId: string, courseId: string, label: string) {
  const q = await prisma.question.create({
    data: {
      examId,
      courseId,
      questionType: "QCS",
      position: 9990 + tempQuestions.length,
      statement: `Question temporaire de vérification des favoris (${label}).`,
      status: "PUBLISHED",
      options: { create: [{ label: "A", text: "A", isCorrect: true }, { label: "B", text: "B", isCorrect: false }] },
    },
    select: { id: true },
  });
  tempQuestions.push(q.id);
  return q.id;
}

async function main() {
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: alger.id, studyYear: { slug: "3a" } }, select: { id: true } });
  const published = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: null, exam: { module: { facultyYearId: year.id } } },
    orderBy: { id: "asc" },
    take: 2,
    select: { id: true, examId: true, courseId: true, questionType: true },
  });
  const caseQuestion = await prisma.question.findFirst({
    where: { status: "PUBLISHED", deletedAt: null, clinicalCaseId: { not: null }, exam: { module: { facultyYearId: year.id } } },
    select: { id: true, clinicalCaseId: true },
  });
  // Another level of Oran: Oran's 3A is open to an Alger 3A student by visit (cross-faculty part 1)
  const oranQuestion = await prisma.question.findFirst({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      exam: { module: { facultyYear: { faculty: { slug: "oran" }, studyYear: { slug: { not: "3a" } } } } },
    },
    select: { id: true, exam: { select: { module: { select: { facultyYearId: true } } } } },
  });
  if (published.length < 2) throw new Error("Seed: two published Alger 3A questions needed");
  const [q1, q2] = published;

  const student = await tempUser("student");
  const other = await tempUser("other");
  const now = Date.now();
  await prisma.subscription.create({
    data: { userId: student.id, facultyYearId: year.id, source: "ADMIN_GRANT", startsAt: new Date(now - 86_400_000), expiresAt: new Date(now + 300 * 86_400_000) },
  });

  const draft = await tempQuestion(q1.examId, q1.courseId, "brouillon");
  const deleted = await tempQuestion(q1.examId, q1.courseId, "supprimée");
  const favoriteIds = [q1.id, q2.id, draft, deleted, ...(caseQuestion ? [caseQuestion.id] : []), ...(oranQuestion ? [oranQuestion.id] : [])];
  for (const [i, questionId] of favoriteIds.entries()) {
    await prisma.favorite.create({ data: { userId: student.id, questionId, createdAt: new Date(now - (i + 1) * 60_000) } });
  }
  await prisma.question.update({ where: { id: draft }, data: { status: "DRAFT" } });
  await prisma.question.update({ where: { id: deleted }, data: { deletedAt: new Date() } });

  console.log("List");
  const list = await listFavorites(student.id, year.id);
  const listed = list.rows.map((r) => r.questionId);
  expect("seeded favorites listed, newest first", listed[0] === q1.id && listed[1] === q2.id, listed.join(","));
  expect("draft and deleted questions hidden", !listed.includes(draft) && !listed.includes(deleted));
  if (oranQuestion) expect("Oran favorite not in the Alger 3A list", !listed.includes(oranQuestion.id));
  if (caseQuestion) expect("case question listed as Cas clinique", list.rows.find((r) => r.questionId === caseQuestion.id)?.kind === "CAS_CLINIQUE");
  expect("modules of the favorites given", list.modules.length > 0 && list.rows.every((r) => list.modules.some((m) => m.id === r.moduleId)));
  expect("rows carry no correction", list.rows.every((r) => !("options" in r) && !("explanation" in r)));
  expect("another student has no favorites", (await listFavorites(other.id, year.id)).rows.length === 0);

  console.log("Detail (no spoilers)");
  const none = await getFavoriteDetail(student.id, alger.id, q1.id);
  expect("starred but in no session → no-session", none.ok && none.detail.status === "no-session");
  const s = await prisma.studySession.create({
    data: {
      userId: student.id,
      facultyYearId: year.id,
      name: PREFIX,
      mode: "BY_QCM",
      questionsCount: 1,
      startedAt: new Date(),
      questions: { create: [{ questionId: q1.id, position: 1 }] },
    },
    select: { id: true },
  });
  const open = await getFavoriteDetail(student.id, alger.id, q1.id);
  expect(
    "not answered yet → question without correction",
    open.ok && open.detail.status === "ok" && !open.detail.corrected && open.detail.question.correction === null,
  );
  await prisma.sessionQuestion.update({
    where: { sessionId_questionId: { sessionId: s.id, questionId: q1.id } },
    data: { answeredAt: new Date(), selectedOptions: ["A"], isCorrect: true },
  });
  const done = await getFavoriteDetail(student.id, alger.id, q1.id);
  expect(
    "answered in practice → correction",
    done.ok && done.detail.status === "ok" && done.detail.corrected && done.detail.question.correction !== null,
  );
  expect("session link in its faculty", done.ok && done.detail.status === "ok" && done.detail.sessionHref.startsWith(`/alger/sessions/${s.id}`));
  const foreign = await getFavoriteDetail(other.id, alger.id, q1.id);
  expect("another student's favorite refused", !foreign.ok);
  if (oranQuestion) {
    const wrongFaculty = await getFavoriteDetail(student.id, alger.id, oranQuestion.id);
    expect("Oran favorite refused from Alger", !wrongFaculty.ok);
  }
  const draftDetail = await getFavoriteDetail(student.id, alger.id, draft);
  expect("draft question refused", !draftDetail.ok);

  console.log("Remove and Annuler");
  const before = await prisma.favorite.findUniqueOrThrow({ where: { userId_questionId: { userId: student.id, questionId: q2.id } } });
  const removed = await removeFavorite(student.id, q2.id);
  expect("remove returns the starring date", removed.createdAt?.getTime() === before.createdAt.getTime());
  expect("removed from the list", !(await listFavorites(student.id, year.id)).rows.some((r) => r.questionId === q2.id));
  const again = await removeFavorite(student.id, q2.id);
  expect("removing twice is harmless", again.createdAt === null);
  const restored = await restoreFavorite(student.id, { questionId: q2.id, createdAt: before.createdAt });
  const after = await prisma.favorite.findUnique({ where: { userId_questionId: { userId: student.id, questionId: q2.id } } });
  expect("restored with its date", restored.ok && after?.createdAt.getTime() === before.createdAt.getTime());
  const future = await restoreFavorite(other.id, { questionId: q2.id, createdAt: new Date(now + 86_400_000) });
  expect("restore refused without access to the year", !future.ok);
  if (oranQuestion) {
    await prisma.favorite.delete({ where: { userId_questionId: { userId: student.id, questionId: oranQuestion.id } } });
    const oran = await restoreFavorite(student.id, { questionId: oranQuestion.id, createdAt: new Date(now) });
    expect("restore refused on an Oran question without Oran access", !oran.ok);
  }

  console.log("Réviser mes favoris");
  const created = await createFavoritesSession(student.id, { yearId: year.id, moduleIds: [], types: [] }, new Date("2026-12-14T12:00:00Z"));
  expect("session created", created.ok);
  if (created.ok) {
    const session = await prisma.studySession.findUniqueOrThrow({
      where: { id: created.sessionId },
      select: { name: true, timing: true, questions: { select: { questionId: true, question: { select: { clinicalCaseId: true } } } } },
    });
    const inSession = new Set(session.questions.map((x) => x.questionId));
    expect("named after the day, Practice mode", session.name.startsWith("Favoris – 14 déc.") && session.timing === "PRACTICE", session.name);
    expect("every listed favorite included", [q1.id, q2.id, ...(caseQuestion ? [caseQuestion.id] : [])].every((id) => inSession.has(id)));
    expect("no draft or deleted favorite", !inSession.has(draft) && !inSession.has(deleted));
    const allowed = new Set([q1.id, q2.id, ...(caseQuestion ? [caseQuestion.id] : [])]);
    const extras = session.questions.filter((x) => !allowed.has(x.questionId));
    expect(
      "only favorites plus the rest of their cases",
      extras.every((x) => x.question.clinicalCaseId !== null && x.question.clinicalCaseId === caseQuestion?.clinicalCaseId),
    );
  }
  const presentKinds = new Set([q1.questionType, q2.questionType, ...(caseQuestion ? ["CAS_CLINIQUE"] : [])]);
  const absent = QUESTION_KINDS.filter((k) => !presentKinds.has(k));
  if (absent.length > 0) {
    const empty = await createFavoritesSession(student.id, { yearId: year.id, moduleIds: [], types: absent });
    expect("types matching no favorite → empty", !empty.ok && empty.reason === "empty");
  }
  const noAccess = await createFavoritesSession(other.id, { yearId: year.id, moduleIds: [], types: [] });
  expect("year without access refused", !noAccess.ok && noAccess.reason === "year");
  if (oranQuestion) {
    const oranYear = await createFavoritesSession(student.id, { yearId: oranQuestion.exam.module.facultyYearId, moduleIds: [], types: [] });
    expect("Oran year refused to an Alger student", !oranYear.ok && oranYear.reason === "year");
  }
}

async function cleanup() {
  // Users cascade to their subscriptions, sessions, answers and favorites
  await prisma.user.deleteMany({ where: { email: { startsWith: `${PREFIX}-` } } });
  if (tempQuestions.length > 0) await prisma.question.deleteMany({ where: { id: { in: tempQuestions } } });
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(async () => {
    await cleanup().catch((error) => console.error("cleanup failed", error));
    const left = await prisma.user.count({ where: { email: { startsWith: `${PREFIX}-` } } });
    console.log(left === 0 ? "Cleaned up." : `⚠ ${left} temporary users left`);
    console.log(failures === 0 ? "All favorites checks passed." : `${failures} check(s) failed.`);
    await prisma.$disconnect();
    process.exit(failures === 0 ? 0 : 1);
  });
