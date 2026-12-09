// Sub admin workspace part 2 checks: npm run redaction-2:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script creates two temporary sub admins
// assigned to Oran and a temporary module with an exam there, then checks "Mes questions"
// (each author sees only their own questions, whatever the URL's `author=`), bulk actions
// and restores refused on another author's question, "Prête à relire" (an unsent draft is
// absent from the admin queue, sent ones and admins' drafts are in it) and the sent-back
// loop (comment in the list, the counts and the editor; saving puts it back in the queue).
// It deletes what it created. Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { bankStateFromParams } from "@/lib/admin/question-bank";
import { emptyForm, type QuestionFormValues } from "@/lib/admin/question-form";
import { prisma } from "@/lib/prisma";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as bank from "@/server/admin/question-bank";
import * as questions from "@/server/admin/questions";
import { getAdminHomeData, getEditorHomeData, getStaffCounts } from "@/server/staff";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check redaction 2 – ";
const EMAIL_PREFIX = "check-redaction-2-";
const EMAIL_DOMAIN = "@tachyqcm.test";
const NOTE = "La réponse C est aussi juste selon le cours de 2023.";
let failures = 0;

type Actor = questions.Actor;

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

function values(courseId: string, statement: string, patch: Partial<QuestionFormValues> = {}) {
  return questionFieldsSchema.parse({ ...emptyForm(), courseId, statement, options: [{ text: "Oui", isCorrect: true }, { text: "Non", isCorrect: false }], ...patch });
}

async function createSubAdmin(tag: string, facultyId: string): Promise<Actor> {
  return prisma.user.create({
    data: { email: `${EMAIL_PREFIX}${tag}${EMAIL_DOMAIN}`, name: `Check ${tag}`, role: "SUB_ADMIN", staffFaculties: { create: [{ facultyId }] } },
    select: { id: true, role: true },
  });
}

async function created(promise: ReturnType<typeof questions.createQuestion>): Promise<string> {
  const result = await promise;
  if (!result.ok) throw new Error("question not created");
  return result.id;
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: EMAIL_DOMAIN } }, select: { id: true, role: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const oran = await prisma.faculty.findUnique({ where: { slug: "oran" }, select: { id: true } });
  if (!oran) throw new Error("Oran is needed: run `npm run seed:demo` first");

  await cleanup(); // leftovers of a crashed run
  try {
    const a = await createSubAdmin("a", oran.id);
    const b = await createSubAdmin("b", oran.id);
    const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: oran.id }, orderBy: { studyYear: { sortOrder: "asc" } }, select: { id: true } });
    const m = await prisma.module.create({ data: { facultyYearId: year.id, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
    const [c1, c2] = await Promise.all(["cours 1", "cours 2"].map((n) => prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}${n}` }, select: { id: true } })));
    const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2004, period: "P1" }, select: { id: true } });
    const ex = exam.id;

    const aDraft = await created(questions.createQuestion(a, oran.id, ex, values(c1.id, "Brouillon de A, encore en cours de saisie")));
    const aSent = await created(questions.createQuestion(a, oran.id, ex, values(c1.id, "Question finie de A, envoyée en relecture"), new Date(), null, true));
    const bDraft = await created(questions.createQuestion(b, oran.id, ex, values(c1.id, "Brouillon de B, rédacteur voisin")));
    const adminDraft = await created(questions.createQuestion(admin, oran.id, ex, values(c1.id, "Brouillon de l'admin, assez long"), new Date(), null, false));
    const fixtureIds = new Set([aDraft, aSent, bDraft, adminDraft]);

    // The queue page loads the oldest 50: the same filter is counted directly (the fixture is the newest)
    const queueHas = async (id: string) => (await prisma.question.count({ where: { id, ...bank.awaitingReviewWhere(oran.id) } })) === 1;

    console.log("Prête à relire");
    expect("an unsent draft is not in the admin queue", !(await queueHas(aDraft)) && !(await queueHas(bDraft)));
    expect("a draft sent by its author is", await queueHas(aSent));
    expect("an admin's draft counts as ready", await queueHas(adminDraft));
    const [counts, home, queue] = await Promise.all([bank.getBankCounts(oran.id), getAdminHomeData(oran.id), bank.getReviewQueue(oran.id, admin.id)]);
    expect("bank 'À relire' count = queue total = faculty home drafts", counts.review === home.drafts && queue.total === home.drafts, `${counts.review} / ${queue.total} / ${home.drafts}`);
    const sentAudit = await prisma.auditLog.count({ where: { entityType: "question", entityId: aSent, action: "UPDATE", after: { path: ["readyForReview"], equals: true } } });
    expect("sending writes an audit row", sentAudit === 1);

    console.log("Mes questions: one author only");
    const aState = bankStateFromParams({ author: b.id, size: "100" });
    const aPage = await bank.listQuestionsAdmin(oran.id, "all", aState, { authorId: a.id });
    const aIds = aPage.rows.map((r) => r.id);
    expect("A's list: own questions only, URL author= ignored", aIds.includes(aDraft) && aIds.includes(aSent) && !aIds.includes(bDraft) && !aIds.includes(adminDraft));
    expect("every row of A's list is A's", (await prisma.question.count({ where: { id: { in: aIds }, NOT: { createdById: a.id } } })) === 0);
    const bPage = await bank.listQuestionsAdmin(oran.id, "all", bankStateFromParams({ size: "100" }), { authorId: b.id });
    expect("B's list: only B's", bPage.rows.every((r) => r.id === bDraft || !fixtureIds.has(r.id)) && bPage.rows.some((r) => r.id === bDraft));
    const statusRow = (id: string) => aPage.rows.find((r) => r.id === id);
    expect("rows say working draft vs in review", statusRow(aDraft)?.ready === false && statusRow(aSent)?.ready === true);
    const reviewOnly = await bank.listQuestionsAdmin(oran.id, "all", bankStateFromParams({ status: "review" }), { authorId: a.id });
    expect("status filter 'En relecture'", reviewOnly.rows.map((r) => r.id).join() === aSent);
    const draftOnly = await bank.listQuestionsAdmin(oran.id, "all", bankStateFromParams({ status: "draft" }), { authorId: a.id });
    expect("status filter 'Brouillon' leaves ready drafts out", draftOnly.rows.map((r) => r.id).join() === aDraft);

    console.log("Bulk actions on another author's question");
    expect("delete refused", await refused(bank.bulkDelete(a, oran.id, [aDraft, bDraft]), questions.NOT_YOURS));
    expect("change course refused", await refused(bank.bulkChangeCourse(a, oran.id, [bDraft], c2.id), questions.NOT_YOURS));
    expect("send to review refused", await refused(bank.bulkSendToReview(a, oran.id, [bDraft]), questions.NOT_YOURS));
    const bRow = await prisma.question.findUnique({ where: { id: bDraft }, select: { deletedAt: true, courseId: true, readyForReviewAt: true } });
    expect("nothing changed on B's draft", bRow?.courseId === c1.id && bRow.deletedAt === null && bRow.readyForReviewAt === null);
    expect("nothing changed on A's draft either (refused as a whole)", (await prisma.question.findUnique({ where: { id: aDraft }, select: { deletedAt: true } }))?.deletedAt === null);
    const moved = await bank.bulkChangeCourse(a, oran.id, [aDraft], c2.id);
    expect("own course change works", moved.changed === 1);
    const sent = await bank.bulkSendToReview(a, oran.id, [aDraft, aSent]);
    expect("bulk send: the working draft sent, the ready one skipped", sent.changed === 1 && sent.skipped === 1 && (await queueHas(aDraft)));

    console.log("Sent back");
    const loaded = await prisma.question.findUniqueOrThrow({ where: { id: aSent }, select: { updatedAt: true } });
    await bank.sendBack(admin, oran.id, aSent, NOTE, loaded.updatedAt);
    expect("out of the queue", !(await queueHas(aSent)));
    const sentBackPage = await bank.listQuestionsAdmin(oran.id, "sentBack", bankStateFromParams({}), { authorId: a.id });
    const sbRow = sentBackPage.rows.find((r) => r.id === aSent);
    expect("in A's 'Renvoyées' with the comment and who", sentBackPage.rows.length === 1 && sbRow?.reviewNote === NOTE && sbRow.reviewedByName !== null && sbRow.reviewedAt !== null);
    const bSentBack = await bank.listQuestionsAdmin(oran.id, "sentBack", bankStateFromParams({}), { authorId: b.id });
    expect("not in B's", bSentBack.rows.length === 0);
    const [aCounts, aHome, aStaff] = await Promise.all([bank.getEditorBankCounts(oran.id, a.id), getEditorHomeData(a.id, oran.id), getStaffCounts(a.id, a.role)]);
    expect("tab, home card and sidebar counts", aCounts.sentBack === 1 && aHome.sentBack === 1 && aStaff.sentBackByFaculty.oran === 1 && aStaff.sentBack === 1);
    const editor = await questions.getQuestionForEdit(a, oran.id, aSent);
    expect("editor banner data", editor?.question?.sentBack?.note === NOTE && editor.question.sentBack.byName !== null && editor.question.ready === false);

    const saved = await questions.updateQuestion(a, oran.id, aSent, values(c1.id, "Question finie de A, corrigée après relecture"), new Date(editor!.question!.updatedAt), false);
    expect("saving answers the comment", saved.ok && saved.wasSentBack === true && saved.ready);
    const afterFix = await prisma.question.findUniqueOrThrow({ where: { id: aSent }, select: { reviewNote: true, updatedAt: true, status: true } });
    expect("comment cleared, back in the queue, still a draft", afterFix.reviewNote === null && afterFix.status === "DRAFT" && (await queueHas(aSent)));
    const again = await questions.updateQuestion(a, oran.id, aSent, values(c1.id, "Question finie de A, retouchée"), afterFix.updatedAt, false);
    expect("editing a ready draft keeps it ready", again.ok && again.ready && (await queueHas(aSent)));
    expect("sent-back counts back to 0", (await bank.getEditorBankCounts(oran.id, a.id)).sentBack === 0);

    console.log("Trash");
    await bank.bulkDelete(a, oran.id, [aDraft]);
    await bank.bulkDelete(b, oran.id, [bDraft]);
    const aTrash = await bank.listQuestionsAdmin(oran.id, "trash", bankStateFromParams({}), { authorId: a.id });
    expect("A's trash: own deleted question only", aTrash.rows.length === 1 && aTrash.rows[0].id === aDraft);
    expect("restoring B's refused", await refused(bank.restoreQuestion(a, oran.id, bDraft), questions.NOT_YOURS));
    const restored = await bank.restoreQuestion(a, oran.id, aDraft);
    expect("restoring own works (as a draft)", restored.status === "DRAFT" && (await prisma.question.findUnique({ where: { id: aDraft }, select: { deletedAt: true } }))?.deletedAt === null);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
  }
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "question", entityId: { in: questionIds } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: EMAIL_PREFIX, endsWith: EMAIL_DOMAIN } } });
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll redaction part 2 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
