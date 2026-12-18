// Sub admin workspace part 1 checks: npm run redaction-1:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script creates two temporary sub admins
// (one assigned to Oran, one "other author"), a temporary module with an exam in Oran and
// one in Alger, then checks that the Oran sub admin types questions and a case they own,
// live at once, is refused on the Alger exam, on another author's (or an admin's) case (edit,
// delete, add a question, move) and on reordering someone else's block; that "Mes
// questions", its bulk actions and its trash reach their own questions only;
// that the admin's rows stay as they were; the "Mes qst" count, the home's last exam and
// the case author backfill. It deletes what it created.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { EXAM_TABLE } from "@/lib/admin/exams";
import { emptyForm, type QuestionFormValues } from "@/lib/admin/question-form";
import { bankStateFromParams } from "@/lib/admin/question-bank";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { prisma } from "@/lib/prisma";
import { caseFieldsSchema } from "@/lib/validations/admin/cases";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as cases from "@/server/admin/cases";
import * as exams from "@/server/admin/exams";
import * as ordering from "@/server/admin/ordering";
import * as bank from "@/server/admin/question-bank";
import * as questions from "@/server/admin/questions";
import { getEditorHomeData } from "@/server/staff";
import { assertStaffFaculty, NOT_YOUR_FACULTY } from "@/server/staff-faculties";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check redaction 1 – ";
const EMAIL_PREFIX = "check-redaction-1-";
const EMAIL_DOMAIN = "@tachyqcm.test";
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

const caseValues = (statement: string) => caseFieldsSchema.parse({ statement });

async function fixture(facultyId: string, tag: string) {
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId }, orderBy: { studyYear: { sortOrder: "asc" } }, select: { id: true } });
  const m = await prisma.module.create({ data: { facultyYearId: year.id, name: `${PREFIX}${tag}`, sortOrder: 999 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}cours` }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2003, period: "P1" }, select: { id: true } });
  return { examId: exam.id, courseId: course.id };
}

async function createSubAdmin(tag: string, facultyIds: string[]): Promise<Actor> {
  const user = await prisma.user.create({
    data: { email: `${EMAIL_PREFIX}${tag}${EMAIL_DOMAIN}`, name: `Check ${tag} Redaction`, role: "SUB_ADMIN", staffFaculties: { create: facultyIds.map((facultyId) => ({ facultyId })) } },
    select: { id: true, role: true },
  });
  return user;
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: EMAIL_DOMAIN } }, select: { id: true, role: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger || !oran) throw new Error("Alger and Oran are needed: run `npm run seed:demo` first");

  await cleanup(); // leftovers of a crashed run
  try {
    const sub = await createSubAdmin("oran", [oran.id]);
    const other = await createSubAdmin("autre", [oran.id]);
    const o = await fixture(oran.id, "oran");
    const a = await fixture(alger.id, "alger");

    console.log("Ownership of new content");
    // The admin types first (an admin's question and case)
    const adminQ = await questions.createQuestion(admin, oran.id, o.examId, values(o.courseId, "Question de l'admin, assez longue"));
    const adminCase = (await cases.createCase(admin, oran.id, o.examId, caseValues("Cas de l'admin : un homme de 60 ans…"))).id;
    const otherCase = (await cases.createCase(other, oran.id, o.examId, caseValues("Cas d'un autre rédacteur : une femme de 30 ans…"))).id;
    if (!adminQ.ok) throw new Error("admin question failed");

    const subQ = await questions.createQuestion(sub, oran.id, o.examId, values(o.courseId, "Question du rédacteur d'Oran, assez longue"));
    const subQ2 = await questions.createQuestion(sub, oran.id, o.examId, values(o.courseId, "Deuxième question du rédacteur d'Oran"));
    if (!subQ.ok || !subQ2.ok) throw new Error("sub admin question failed");
    const subRow = await prisma.question.findUnique({ where: { id: subQ.id }, select: { status: true, createdById: true } });
    expect("sub admin's question is live at once and theirs", subRow?.status === "PUBLISHED" && subRow.createdById === sub.id);
    const subCase = (await cases.createCase(sub, oran.id, o.examId, caseValues("Cas du rédacteur : un enfant de 4 ans…"))).id;
    const caseRow = await prisma.clinicalCase.findUnique({ where: { id: subCase }, select: { createdById: true } });
    expect("a new case records its author", caseRow?.createdById === sub.id);
    const inCase = await questions.createQuestion(sub, oran.id, o.examId, values(o.courseId, "Question dans le cas du rédacteur"), new Date(), subCase);
    expect("sub admin adds a question to their own case", inCase.ok);
    const inCase2 = await questions.createQuestion(sub, oran.id, o.examId, values(o.courseId, "Seconde question dans le cas du rédacteur"), new Date(), subCase);
    if (!inCase.ok || !inCase2.ok) throw new Error("case question failed");

    console.log("Other faculty");
    expect("Alger exam refused through Oran", await refused(questions.createQuestion(sub, oran.id, a.examId, values(a.courseId, "Hors faculté, assez longue")), "Introuvable"));
    expect("Alger exam outline not found from Oran", (await exams.getExamOutline(oran.id, a.examId)) === null);
    expect("Alger refused to an Oran-only sub admin (actions)", await refused(assertStaffFaculty(sub, alger.id), NOT_YOUR_FACULTY));

    console.log("Someone else's case");
    const editor = await cases.getCaseEditor(sub, oran.id, otherCase);
    expect("case page read-only with its author's name", editor?.canEdit === false && editor.clinicalCase?.createdByName === "Check autre Redaction");
    expect("own case page editable", (await cases.getCaseEditor(sub, oran.id, subCase))?.canEdit === true);
    const exp = { statement: editor!.clinicalCase!.statement, imageUrl: null, imageAlt: null };
    expect("edit refused", await refused(cases.updateCase(sub, oran.id, otherCase, caseValues("Cas modifié par un autre, assez long"), exp), cases.NOT_YOUR_CASE));
    expect("delete refused", await refused(cases.deleteCase(sub, oran.id, otherCase), cases.NOT_YOUR_CASE));
    expect("adding a question refused", await refused(questions.createQuestion(sub, oran.id, o.examId, values(o.courseId, "Dans le cas d'un autre, assez longue"), new Date(), otherCase), questions.NOT_YOUR_CASE_QUESTIONS));
    expect("new-question page of that case read-only", (await questions.getNewQuestionEditor(sub, oran.id, o.examId, otherCase))?.canEdit === false);
    expect("moving that case refused", await refused(ordering.moveBlock(sub, oran.id, o.examId, { kind: "case", id: otherCase }, 1), ordering.NOT_YOURS_TO_MOVE));
    expect("putting own question into it refused", await refused(ordering.moveQuestionToCase(sub, oran.id, subQ2.id, otherCase), ordering.NOT_YOURS_TO_MOVE));
    expect("admin case (moving) refused", await refused(ordering.moveBlock(sub, oran.id, o.examId, { kind: "case", id: adminCase }, 1), ordering.NOT_YOURS_TO_MOVE));
    expect("admin case (editing) refused", await refused(cases.deleteCase(sub, oran.id, adminCase), cases.NOT_YOUR_CASE));

    console.log("Someone else's question");
    expect("moving the admin's question refused", await refused(ordering.moveBlock(sub, oran.id, o.examId, { kind: "question", id: adminQ.id }, 1), ordering.NOT_YOURS_TO_MOVE));
    expect("admin's question page read-only", (await questions.getQuestionForEdit(sub, oran.id, adminQ.id))?.canEdit === false);
    expect("editing it refused", await refused(questions.updateQuestion(sub, oran.id, adminQ.id, values(o.courseId, "Réécrite par le rédacteur"), new Date(), false), questions.NOT_YOURS));
    expect("deleting it refused", await refused(questions.softDeleteQuestion(sub, oran.id, adminQ.id), questions.NOT_YOURS));

    console.log("Own moves");
    await ordering.moveBlock(sub, oran.id, o.examId, { kind: "question", id: subQ2.id }, 1);
    let layout = (await ordering.loadLayout(prisma, o.examId)).layout;
    expect("own question moved first", layout.blocks[0]?.id === subQ2.id);
    await ordering.moveBlock(sub, oran.id, o.examId, { kind: "case", id: subCase }, 1);
    layout = (await ordering.loadLayout(prisma, o.examId)).layout;
    expect("own case moved first", layout.blocks[0]?.id === subCase);
    await ordering.moveInCase(sub, oran.id, subCase, inCase2.id, 1);
    layout = (await ordering.loadLayout(prisma, o.examId)).layout;
    expect("order inside own case", layout.caseQuestions[subCase]?.[0] === inCase2.id);
    await ordering.moveQuestionToCase(sub, oran.id, subQ2.id, subCase);
    layout = (await ordering.loadLayout(prisma, o.examId)).layout;
    expect("own question into own case", layout.caseQuestions[subCase]?.includes(subQ2.id) === true);
    // The admin still moves anything (and the other author's case)
    await ordering.moveBlock(admin, oran.id, o.examId, { kind: "case", id: otherCase }, 1);
    expect("admin moves another author's case", (await ordering.loadLayout(prisma, o.examId)).layout.blocks[0]?.id === otherCase);

    console.log("Mes questions: own questions only");
    const loaded = await questions.getQuestionForEdit(sub, oran.id, subQ.id);
    const saved = await questions.updateQuestion(sub, oran.id, subQ.id, values(o.courseId, "Question du rédacteur d'Oran, corrigée"), new Date(loaded!.question!.updatedAt), false);
    expect("own live question edited (D5)", saved.ok);
    const mine = (page: { rows: { id: string }[] }) => page.rows.map((r) => r.id);
    const list = mine(await bank.listQuestionsAdmin(oran.id, "all", bankStateFromParams({ author: admin.id, size: "100" }), { authorId: sub.id }));
    expect("list: own 4 only, URL author= ignored", list.length === 4 && list.includes(subQ.id) && !list.includes(adminQ.id), String(list.length));
    expect("bulk delete with someone else's question refused as a whole", await refused(bank.bulkDelete(sub, oran.id, [subQ.id, adminQ.id]), questions.NOT_YOURS));
    expect("bulk course change on someone else's refused", await refused(bank.bulkChangeCourse(sub, oran.id, [adminQ.id], o.courseId), questions.NOT_YOURS));
    expect("nothing deleted", (await prisma.question.count({ where: { id: { in: [subQ.id, adminQ.id] }, deletedAt: null } })) === 2);
    await bank.bulkDelete(sub, oran.id, [subQ.id]);
    expect("own trash lists it, the other sub admin's doesn't", mine(await bank.listQuestionsAdmin(oran.id, "trash", bankStateFromParams({}), { authorId: sub.id })).join() === subQ.id && mine(await bank.listQuestionsAdmin(oran.id, "trash", bankStateFromParams({}), { authorId: other.id })).length === 0);
    expect("someone else can't restore it", await refused(bank.restoreQuestion(other, oran.id, subQ.id), questions.NOT_YOURS));
    await bank.restoreQuestion(sub, oran.id, subQ.id);
    expect("its author restores it, live again", (await prisma.question.count({ where: { id: subQ.id, deletedAt: null, status: "PUBLISHED" } })) === 1);

    console.log("Admin rows unchanged");
    const [aq, ac] = await Promise.all([
      prisma.question.findUnique({ where: { id: adminQ.id }, select: { statement: true, status: true, deletedAt: true, clinicalCaseId: true, createdById: true } }),
      prisma.clinicalCase.findUnique({ where: { id: adminCase }, select: { statement: true, deletedAt: true, createdById: true } }),
    ]);
    expect("admin question as typed", aq?.statement === "Question de l'admin, assez longue" && aq.status === "PUBLISHED" && aq.deletedAt === null && aq.clinicalCaseId === null && aq.createdById === admin.id);
    expect("admin case as typed", ac?.statement === "Cas de l'admin : un homme de 60 ans…" && ac.deletedAt === null && ac.createdById === admin.id);

    console.log("Workspace data");
    const outline = await exams.getExamOutline(oran.id, o.examId);
    const allQ = outline!.items.flatMap((i) => (i.kind === "question" ? [i.question] : i.questions));
    const otherItem = outline!.items.find((i) => i.kind === "case" && i.id === otherCase);
    expect("outline carries authors", allQ.every((q) => q.createdById !== null) && otherItem?.kind === "case" && otherItem.authorName === "Check R.");
    const page = await exams.listExamsAdmin(oran.id, tableStateFromParams({}, EXAM_TABLE), { authorId: sub.id, mineOnly: true });
    const mineRow = page.rows.find((r) => r.id === o.examId);
    expect("'Mes qst' = the sub admin's live questions", mineRow?.mine === 4, String(mineRow?.mine));
    expect("'Mes examens' lists only exams with their questions", page.rows.every((r) => (r.mine ?? 0) > 0) && page.mineQuestions === 4);
    const plain = await exams.listExamsAdmin(oran.id, tableStateFromParams({}, EXAM_TABLE));
    expect("admin list has no 'Mes qst'", plain.rows.every((r) => r.mine === undefined));
    const home = await getEditorHomeData(sub.id, oran.id);
    expect("home: last exam with its label", home.lastExam?.id === o.examId && home.lastExam.label.includes("2003 · P1 · Externat"), home.lastExam?.label);

    console.log("Backfill");
    const missing = await prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM clinical_cases cc
      WHERE cc.created_by_id IS NULL
        AND EXISTS (SELECT 1 FROM audit_logs al JOIN users u ON u.id = al.actor_id
                    WHERE al.entity_type = 'clinical_case' AND al.action = 'CREATE' AND al.entity_id = cc.id)`;
    expect("every case with a known creator has its author", missing[0]?.n === 0, String(missing[0]?.n));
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
  const caseIds = (await prisma.clinicalCase.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((c) => c.id);
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.clinicalCase.deleteMany({ where: { id: { in: caseIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityType: { in: ["question", "clinical_case"] }, entityId: { in: [...questionIds, ...caseIds] } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: EMAIL_PREFIX, endsWith: EMAIL_DOMAIN } } });
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll redaction part 1 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
