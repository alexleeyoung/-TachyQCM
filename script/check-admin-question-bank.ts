// Admin question bank checks: npm run admin-question-bank:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script builds its own fixture (two
// temporary modules in Alger 3A, an exam, a clinical case, courses, questions), then checks
// search and filters, the faculty scope (Oran never lists Alger's questions, mixed ids are
// refused as a whole), bulk publish / unpublish / course change / delete, the review queue
// (send back with a comment, the author's save, publish), the trash and restore. It
// deletes everything it created. Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { bankStateFromParams, daysAgo } from "@/lib/admin/question-bank";
import { algiersDay } from "@/lib/streak";
import { emptyForm, type OptionDraft, type QuestionFormValues } from "@/lib/admin/question-form";
import { prisma } from "@/lib/prisma";
import type { Params } from "@/lib/sessions/url";
import { caseFieldsSchema } from "@/lib/validations/admin/cases";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as cases from "@/server/admin/cases";
import * as bank from "@/server/admin/question-bank";
import * as questions from "@/server/admin/questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check bank – ";
let failures = 0;
const startedAt = new Date();

let facultyId = "";
let otherFacultyId = "";

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refused(promise: Promise<unknown>, message: string): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof Error && error.message.includes(message);
  }
}

const opts = (...rows: [string, boolean?][]): OptionDraft[] => rows.map(([text, isCorrect = false]) => ({ text, isCorrect }));
const values = (patch: Partial<QuestionFormValues>) => questionFieldsSchema.parse({ ...emptyForm(), ...patch });

type Actor = questions.Actor;

/** The bank of a faculty for some URL params (tab "Toutes" unless given). */
async function list(faculty: string, params: Params, tab: "all" | "review" | "trash" = "all") {
  return bank.listQuestionsAdmin(faculty, tab, bankStateFromParams({ size: "100", ...params }));
}

async function fixture(yearId: string, admin: Actor, sub: Actor | null) {
  const m = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  const other = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}autre`, sortOrder: 1000 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}valvulopathies` }, select: { id: true } });
  const course2 = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}endocardite`, sortOrder: 1 }, select: { id: true } });
  const outside = await prisma.course.create({ data: { moduleId: other.id, name: `${PREFIX}ailleurs` }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2002, period: "P2" }, select: { id: true } });

  // `sendToReview`: a sub admin's draft reaches the queue once sent (redaction part 2); admins' drafts always do
  const make = async (actor: Actor, patch: Partial<QuestionFormValues>, caseId: string | null = null) => {
    const r = await questions.createQuestion(actor, facultyId, exam.id, values({ courseId: course.id, options: opts(["Oui", true], ["Non"]), ...patch }), new Date(), caseId, true);
    if (!r.ok) throw new Error("create failed");
    return r.id;
  };
  // Accented words in the statement and in an option only, to check the accent-insensitive search
  const q1 = await make(admin, { statement: `${PREFIX}La pénicilline G traite l'endocardite à streptocoque ?`, explanation: "Oui." });
  const q2 = await make(sub ?? admin, { statement: `${PREFIX}Quel souffle évoque un rétrécissement aortique serré ?`, options: opts(["Souffle éjectionnel", true], ["Roulement diastolique"]) });
  const q3 = await make(admin, { statement: `${PREFIX}Question déjà publiée sur les valves cardiaques.`, status: "PUBLISHED", explanation: "Car." });
  const kase = await cases.createCase(admin, facultyId, exam.id, caseFieldsSchema.parse({ statement: `${PREFIX}Patient de 60 ans, dyspnée d'effort et syncope à l'effort.` }));
  const q4 = await make(admin, { statement: `${PREFIX}Dans ce cas, quel examen demander en premier ?` }, kase.id);
  return { moduleId: m.id, examId: exam.id, courseId: course.id, course2Id: course2.id, outsideId: outside.id, caseId: kase.id, q1, q2, q3, q4 };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

const ids = (page: { rows: { id: string }[] }) => page.rows.map((r) => r.id);

async function checkSearch(f: Fixture) {
  console.log("Search and filters");
  expect("accent-insensitive search in the statement", ids(await list(facultyId, { q: "PENICILLINE streptocoque" })).join() === f.q1);
  // Scoped to the fixture's module: seeded cardiology questions may use the same words
  expect("search in the options", ids(await list(facultyId, { q: "roulement diastolique", module: f.moduleId })).join() === f.q2);
  expect("#id jumps to one question", ids(await list(facultyId, { q: `#${f.q3.slice(0, 10)}` })).join() === f.q3);
  expect("LIKE wildcards are literal", (await list(facultyId, { q: `${PREFIX}%` })).total === 0);

  const inModule = await list(facultyId, { module: f.moduleId });
  expect("module filter: the 4 fixture questions", inModule.total === 4, String(inModule.total));
  expect("case filter", ids(await list(facultyId, { module: f.moduleId, type: "CASE" })).join() === f.q4);
  // Every fixture draft is ready (admins' drafts, the sub admin's sent): "En relecture", none "Brouillon"
  expect("status filter: drafts in review", (await list(facultyId, { module: f.moduleId, status: "review" })).total === 3);
  expect("status filter: no working draft", (await list(facultyId, { module: f.moduleId, status: "draft" })).total === 0);
  const noExplanation = ids(await list(facultyId, { module: f.moduleId, flag: "noExplanation" }));
  expect("flag: without explanation", noExplanation.length === 2 && !noExplanation.includes(f.q1) && !noExplanation.includes(f.q3));
  expect("course filter", (await list(facultyId, { course: f.course2Id })).total === 0);
  expect("created today", (await list(facultyId, { module: f.moduleId, createdFrom: algiersDay(new Date()) })).total === 4);
  expect("created before yesterday: none", (await list(facultyId, { module: f.moduleId, createdTo: daysAgo(new Date(), 2) })).total === 0);
  const sorted = ids(await list(facultyId, { module: f.moduleId, sort: "oldest" }));
  expect("oldest first", sorted[0] === f.q1 && sorted[3] === f.q4);
  expect("a page past the end shows the last one", (await list(facultyId, { module: f.moduleId, page: "9" })).rows.length === 4);
  const row = (await list(facultyId, { q: `#${f.q4}` })).rows[0];
  expect("row: case flag, course, exam label, author", row?.inCase === true && row.courseName.startsWith(PREFIX) && row.examLabel.endsWith("2002 · P2") && row.authorName !== null);

  if (otherFacultyId) {
    expect("Oran's bank never lists Alger's questions", (await list(otherFacultyId, { q: PREFIX.trim() })).total === 0);
    expect("Oran's review queue has none of them", !(await bank.getReviewQueue(otherFacultyId, "x")).items.some((i) => i.id === f.q1));
  }
}

async function checkScope(admin: Actor, f: Fixture) {
  console.log("Faculty scope of bulk actions");
  if (!otherFacultyId) return console.log("  (skipped: no Oran faculty on this branch)");
  expect("ids of Alger refused from Oran", await refused(bank.bulkPublish(admin, otherFacultyId, [f.q1]), "introuvables"));
  const foreign = await prisma.question.findFirst({ where: { deletedAt: null, exam: { module: { facultyYear: { facultyId: otherFacultyId } } } }, select: { id: true } });
  if (foreign) {
    expect("a mixed selection is refused as a whole", await refused(bank.bulkDelete(admin, facultyId, [f.q1, foreign.id]), "introuvables"));
    expect("…and nothing changed", (await prisma.question.findUnique({ where: { id: f.q1 }, select: { deletedAt: true } }))?.deletedAt === null);
  }
}

async function checkBulk(admin: Actor, sub: Actor | null, f: Fixture) {
  console.log("Bulk publish, unpublish, course");
  const exam = () => prisma.exam.findUniqueOrThrow({ where: { id: f.examId }, select: { publishedAt: true } });
  const firstPublish = (await exam()).publishedAt;
  const published = await bank.bulkPublish(admin, facultyId, [f.q1, f.q3]);
  expect("publish: drafts only (published one skipped)", published.changed === 1 && published.skipped === 1);
  const q1 = await prisma.question.findUniqueOrThrow({ where: { id: f.q1 }, select: { status: true, reviewedById: true, reviewedAt: true } });
  expect("published and marked reviewed by the admin", q1.status === "PUBLISHED" && q1.reviewedById === admin.id && q1.reviewedAt !== null);
  expect("exam publishedAt kept from its first publish", (await exam()).publishedAt?.getTime() === firstPublish?.getTime());
  const audits = await prisma.auditLog.count({ where: { entityType: "question", entityId: f.q1, action: "PUBLISH", facultyId, createdAt: { gte: startedAt } } });
  expect("one PUBLISH audit row with the faculty", audits === 1);

  const back = await bank.bulkUnpublish(admin, facultyId, [f.q1, f.q2]);
  expect("unpublish: published ones only", back.changed === 1 && back.skipped === 1);
  expect("…back to draft", (await prisma.question.findUniqueOrThrow({ where: { id: f.q1 }, select: { status: true } })).status === "DRAFT");

  expect("course of another module refused", await refused(bank.bulkChangeCourse(admin, facultyId, [f.q1, f.q2], f.outsideId), "module de toutes"));
  const moved = await bank.bulkChangeCourse(admin, facultyId, [f.q1, f.q2], f.course2Id);
  const courses = await prisma.question.findMany({ where: { id: { in: [f.q1, f.q2] } }, select: { courseId: true } });
  expect("course changed for both", moved.changed === 2 && courses.every((c) => c.courseId === f.course2Id));
  const courseAudit = await prisma.auditLog.findFirst({ where: { entityType: "question", entityId: f.q2, action: "UPDATE", createdAt: { gte: startedAt } }, orderBy: { createdAt: "desc" }, select: { after: true } });
  expect("course change audited", JSON.stringify(courseAudit?.after).includes(f.course2Id));

  if (sub) {
    expect("sub admin can't publish", await refused(bank.bulkPublish(sub, facultyId, [f.q2]), "administrateurs"));
    expect("sub admin can't delete someone else's question", await refused(bank.bulkDelete(sub, facultyId, [f.q1]), "tes propres"));
  }
}

async function checkReview(admin: Actor, sub: Actor | null, f: Fixture) {
  console.log("Review queue");
  const before = await bank.getReviewQueue(facultyId, admin.id);
  const item = before.items.find((i) => i.id === f.q2);
  if (before.total <= before.items.length) expect("draft in the queue, with its correction", item?.values.options[0]?.isCorrect === true);
  const caseItem = before.items.find((i) => i.id === f.q4);
  if (before.total <= before.items.length) expect("case question carries its case", caseItem?.clinicalCase?.info.caseNumber === 1 && caseItem.number === 4, String(caseItem?.number));
  const counts = await bank.getBankCounts(facultyId);
  expect("tab count matches the queue", counts.review === before.total);

  const version = await prisma.question.findUniqueOrThrow({ where: { id: f.q2 }, select: { updatedAt: true } });
  expect("stale version refused", await refused(bank.sendBack(admin, facultyId, f.q2, "Corrige", new Date(0)), "déjà été traitée"));
  await bank.sendBack(admin, facultyId, f.q2, "Ajoute une explication.", version.updatedAt);
  const sent = await prisma.question.findUniqueOrThrow({ where: { id: f.q2 }, select: { status: true, reviewNote: true, updatedAt: true } });
  expect("sent back: still a draft with the comment", sent.status === "DRAFT" && sent.reviewNote === "Ajoute une explication.");
  expect("…out of the queue", !(await bank.getReviewQueue(facultyId, admin.id)).items.some((i) => i.id === f.q2));
  expect("…listed as Renvoyée", ids(await list(facultyId, { module: f.moduleId, status: "sentBack" })).join() === f.q2);
  expect("sending back twice is refused", await refused(bank.sendBack(admin, facultyId, f.q2, "Encore", sent.updatedAt), "déjà été traitée"));

  // The author saves it again: the comment is answered, it comes back to the queue
  const author = sub ?? admin;
  const loaded = await questions.getQuestionForEdit(author, facultyId, f.q2);
  const saved = await questions.updateQuestion(author, facultyId, f.q2, questionFieldsSchema.parse({ ...loaded!.question!.values, explanation: "Souffle systolique éjectionnel." }), new Date(loaded!.question!.updatedAt), false);
  const fixed = await prisma.question.findUniqueOrThrow({ where: { id: f.q2 }, select: { reviewNote: true, updatedAt: true } });
  expect("author's save clears the comment", saved.ok && fixed.reviewNote === null);
  expect("…back in the queue", (await bank.getBankCounts(facultyId)).review === before.total);

  await bank.publishReviewed(admin, facultyId, f.q2, fixed.updatedAt);
  const after = await bank.getReviewQueue(facultyId, admin.id);
  expect("Publier: published, out of the queue", (await prisma.question.findUniqueOrThrow({ where: { id: f.q2 }, select: { status: true } })).status === "PUBLISHED" && !after.items.some((i) => i.id === f.q2));
  // Counted once per question (q1 was already reviewed by the bulk publish before)
  expect("reviewed today counts it", after.reviewedToday === before.reviewedToday + 1, `${before.reviewedToday} → ${after.reviewedToday}`);
  expect("publishing it again is refused", await refused(bank.publishReviewed(admin, facultyId, f.q2, fixed.updatedAt), "déjà été traitée"));
  const noteAudit = await prisma.auditLog.count({ where: { entityType: "question", entityId: f.q2, facultyId, createdAt: { gte: startedAt }, action: { in: ["UPDATE", "PUBLISH"] } } });
  expect("send back and publish audited", noteAudit >= 3);
}

async function checkTrash(admin: Actor, f: Fixture) {
  console.log("Delete, trash, restore");
  const deleted = await bank.bulkDelete(admin, facultyId, [f.q1, f.q4]);
  expect("two drafts deleted", deleted.changed === 2 && deleted.touchedPublished === false);
  const live = await prisma.question.findMany({ where: { examId: f.examId, deletedAt: null, clinicalCaseId: null }, orderBy: { position: "asc" }, select: { position: true } });
  const casePos = (await prisma.clinicalCase.findUniqueOrThrow({ where: { id: f.caseId }, select: { position: true } })).position;
  expect("exam renumbered without gaps", [...live.map((q) => q.position), casePos].sort().join() === "1,2,3", [...live.map((q) => q.position), casePos].join());
  const trash = await list(facultyId, { q: PREFIX.trim() }, "trash");
  expect(
    "trash lists them, with who deleted and when",
    trash.total === 2 && trash.rows.every((r) => r.deletedByName !== null && r.deletedAt !== null),
    JSON.stringify(trash.rows.map((r) => ({ id: r.id, by: r.deletedByName, at: r.deletedAt }))),
  );
  expect("not in the bank any more", !ids(await list(facultyId, { module: f.moduleId })).includes(f.q1));
  expect("restoring a live question is refused", await refused(bank.restoreQuestion(admin, facultyId, f.q3), "corbeille"));

  const restored = await bank.restoreQuestion(admin, facultyId, f.q1);
  const q1 = await prisma.question.findUniqueOrThrow({ where: { id: f.q1 }, select: { deletedAt: true, position: true, status: true } });
  expect("restored at the end of its exam, status kept", q1.deletedAt === null && q1.position === 4 && q1.status === "DRAFT" && !restored.leftCase, String(q1.position));

  // Its case deleted meanwhile (soft: a deleted question still points to it) → back standalone, as a draft
  await prisma.question.update({ where: { id: f.q4 }, data: { status: "PUBLISHED" } });
  await cases.deleteCase(admin, facultyId, f.caseId);
  const caseRow = await prisma.clinicalCase.findUniqueOrThrow({ where: { id: f.caseId }, select: { deletedAt: true } });
  expect("case soft-deleted", caseRow.deletedAt !== null);
  const r4 = await bank.restoreQuestion(admin, facultyId, f.q4);
  const q4 = await prisma.question.findUniqueOrThrow({ where: { id: f.q4 }, select: { clinicalCaseId: true, status: true, deletedAt: true } });
  expect("case gone: restored standalone and as a draft", r4.leftCase && q4.clinicalCaseId === null && q4.status === "DRAFT" && q4.deletedAt === null);
  if (otherFacultyId) expect("restore from another faculty refused", await refused(bank.restoreQuestion(admin, otherFacultyId, f.q1), "corbeille"));
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  const caseIds = (await prisma.clinicalCase.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((c) => c.id);
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.clinicalCase.deleteMany({ where: { id: { in: caseIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: [...questionIds, ...caseIds] } } });
}

async function main() {
  const [admin, sub] = await Promise.all([
    prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findFirst({ where: { role: "SUB_ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
  ]);
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger) throw new Error("No Alger faculty: run `npm run seed:demo` first");
  facultyId = alger.id;
  otherFacultyId = oran?.id ?? "";
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(); // leftovers of a crashed run
  try {
    const f = await fixture(year.id, admin, sub);
    await checkSearch(f);
    await checkScope(admin, f);
    await checkBulk(admin, sub, f);
    await checkReview(admin, sub, f);
    await checkTrash(admin, f);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin question bank checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
