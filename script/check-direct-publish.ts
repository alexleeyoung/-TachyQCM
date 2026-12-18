// Direct publish checks: npm run direct-publish:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script creates two temporary Oran sub
// admins, a student subscribed to an Oran year, a temporary module in Oran and one in
// Alger, then checks that a sub admin creates an exam, a course, a question and a case the
// student gets at once; that Alger's exams and someone else's exam are refused; that
// "gratuit" from a sub admin is ignored; that an import is live at once and can be undone;
// that Supprimer hides a question from new sessions and Restaurer brings it back, with its
// clinical case when the case was deleted. It deletes what it created. Runs tsx with
// `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { examToTable, type ExportItem } from "@/lib/admin/import/export";
import type { RawRow } from "@/lib/admin/import/parse";
import { emptyForm } from "@/lib/admin/question-form";
import { prisma } from "@/lib/prisma";
import { caseFieldsSchema } from "@/lib/validations/admin/cases";
import type { ExamFields } from "@/lib/validations/admin/exams";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as cases from "@/server/admin/cases";
import * as exams from "@/server/admin/exams";
import * as imports from "@/server/admin/import";
import { createCourses } from "@/server/admin/modules";
import * as bank from "@/server/admin/question-bank";
import * as questions from "@/server/admin/questions";
import { createExamSession } from "@/server/sessions";
import { assertStaffFaculty, NOT_YOUR_FACULTY } from "@/server/staff-faculties";
import { loadYearExams } from "@/server/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check direct publish – ";
const EMAIL_PREFIX = "check-direct-publish-";
const EMAIL_DOMAIN = "@tachyqcm.test";
let failures = 0;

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

const values = (courseId: string, statement: string) =>
  questionFieldsSchema.parse({ ...emptyForm(), courseId, statement: `${PREFIX}${statement}`, options: [{ text: "Oui", isCorrect: true }, { text: "Non", isCorrect: false }] });

async function createSubAdmin(tag: string, facultyId: string): Promise<questions.Actor> {
  return prisma.user.create({
    data: { email: `${EMAIL_PREFIX}${tag}${EMAIL_DOMAIN}`, name: `Check ${tag}`, role: "SUB_ADMIN", staffFaculties: { create: [{ facultyId }] } },
    select: { id: true, role: true },
  });
}

async function fixtureModule(facultyId: string) {
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, isActive: true }, orderBy: { studyYear: { sortOrder: "asc" } }, select: { id: true } });
  const m = await prisma.module.create({ data: { facultyYearId: year.id, name: `${PREFIX}${facultyId}`, sortOrder: 999 }, select: { id: true } });
  return { yearId: year.id, moduleId: m.id };
}

async function created(promise: ReturnType<typeof questions.createQuestion>): Promise<string> {
  const r = await promise;
  if (!r.ok) throw new Error("create failed");
  return r.id;
}

async function main() {
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger || !oran) throw new Error("Alger and Oran are needed: run `npm run seed:demo` first");

  await cleanup(); // leftovers of a crashed run
  try {
    const a = await createSubAdmin("a", oran.id);
    const b = await createSubAdmin("b", oran.id);
    const o = await fixtureModule(oran.id);
    const g = await fixtureModule(alger.id);
    const now = new Date();
    const student = await prisma.user.create({
      data: {
        email: `${EMAIL_PREFIX}etudiant${EMAIL_DOMAIN}`,
        name: "Check étudiant",
        emailVerified: now,
        subscriptions: { create: { facultyYearId: o.yearId, source: "ADMIN_GRANT", startsAt: new Date(now.getTime() - 60_000), expiresAt: new Date(now.getTime() + 24 * 3600_000) } },
      },
      select: { id: true },
    });

    console.log("A sub admin creates an exam");
    const fields: ExamFields = { moduleId: o.moduleId, kind: "EXTERNAT", examYear: 2006, period: "P1", isFreeSample: true };
    const exam = await exams.createExam(a, oran.id, fields);
    if (!exam.ok) throw new Error("exam refused");
    const row = await prisma.exam.findUniqueOrThrow({ where: { id: exam.id }, select: { createdById: true, isFreeSample: true, publishedAt: true } });
    expect("exam created, theirs", row.createdById === a.id && row.publishedAt === null);
    expect("'gratuit' from a sub admin ignored", !row.isFreeSample);
    const twice = await exams.createExam(b, oran.id, fields);
    expect("the same exam again: the existing one is returned", !twice.ok && twice.existingId === exam.id);
    expect("an Alger module is refused", await refused(exams.createExam(a, oran.id, { ...fields, moduleId: g.moduleId }), "Introuvable"));
    expect("Alger itself is refused (action guard)", await refused(assertStaffFaculty(a, alger.id), NOT_YOUR_FACULTY));
    const stored = { ...fields, isFreeSample: false };
    expect("someone else's exam: edit refused", await refused(exams.updateExam(b, oran.id, exam.id, { ...stored, period: "P2" }, stored), exams.NOT_YOUR_EXAM));
    expect("someone else's exam: delete refused", await refused(exams.deleteExam(b, oran.id, exam.id), exams.NOT_YOUR_EXAM));
    const edited = await exams.updateExam(a, oran.id, exam.id, { ...stored, period: "P3", isFreeSample: true }, stored);
    const after = await prisma.exam.findUniqueOrThrow({ where: { id: exam.id }, select: { period: true, isFreeSample: true } });
    expect("own exam edited, still not free", edited.ok && after.period === "P3" && !after.isFreeSample);
    const spare = await exams.createExam(a, oran.id, { ...stored, period: "P4" });
    expect("own empty exam deleted", spare.ok && (await exams.deleteExam(a, oran.id, spare.id)).ok);

    console.log("Course and questions, live at once");
    await createCourses(a.id, oran.id, o.moduleId, [`${PREFIX}cours`]);
    const course = await prisma.course.findFirstOrThrow({ where: { moduleId: o.moduleId }, select: { id: true, name: true } });
    const inCatalog = async () => (await loadYearExams(o.yearId)).find((e) => e.id === exam.id)?.questionCount ?? 0;
    expect("an empty exam isn't in the student catalog", (await inCatalog()) === 0);
    const q1 = await created(questions.createQuestion(a, oran.id, exam.id, values(course.id, "première question")));
    const caseId = (await cases.createCase(a, oran.id, exam.id, caseFieldsSchema.parse({ statement: `${PREFIX}Un homme de 60 ans consulte…` }))).id;
    const q2 = await created(questions.createQuestion(a, oran.id, exam.id, values(course.id, "question du cas"), new Date(), caseId));
    expect("exam publishedAt set", (await prisma.exam.findUniqueOrThrow({ where: { id: exam.id }, select: { publishedAt: true } })).publishedAt !== null);
    expect("in the catalog with its 2 questions", (await inCatalog()) === 2);

    /** The questions a new by-exam session of the student gets, in order. */
    const session = async (): Promise<string> => {
      const r = await createExamSession(student.id, { yearId: o.yearId, examIds: [exam.id], name: "", timing: "PRACTICE", timeLimitMinutes: null });
      if (!r.ok) return `refused: ${JSON.stringify(r)}`;
      const rows = await prisma.sessionQuestion.findMany({ where: { sessionId: r.sessionId }, orderBy: { position: "asc" }, select: { questionId: true } });
      return rows.map((x) => x.questionId).join();
    };
    const first = await session();
    expect("the student's session gets both at once", first === [q1, q2].join(), first);

    console.log("Supprimer and Restaurer");
    await questions.softDeleteQuestion(a, oran.id, q1);
    expect("deleted: gone from new sessions", (await session()) === q2);
    await bank.restoreQuestion(a, oran.id, q1);
    expect("restored: back for students", (await session()).split(",").includes(q1));
    const gone = await questions.softDeleteQuestion(a, oran.id, q2);
    expect("last question of the case", gone.emptiedCaseId === caseId);
    await cases.deleteCase(a, oran.id, caseId);
    const restored = await bank.restoreQuestion(a, oran.id, q2);
    const back = await prisma.question.findUniqueOrThrow({ where: { id: q2 }, select: { clinicalCaseId: true, clinicalCase: { select: { deletedAt: true } } } });
    expect("a question of a deleted case returns with its case", restored.restoredCase && back.clinicalCaseId === caseId && back.clinicalCase?.deletedAt === null);
    expect("…and students get it", (await session()).split(",").includes(q2));

    console.log("Import, live at once");
    const item: ExportItem = {
      kind: "question",
      question: { type: "QCM", courseName: course.name, statement: `${PREFIX}question importée`, options: [{ label: "A", text: "Oui", isCorrect: true }, { label: "B", text: "Non", isCorrect: false }], answerText: null, explanation: "Car." },
    };
    const [head, ...lines] = examToTable([item]);
    const rows: RawRow[] = lines.map((cells, i) => ({ line: i + 2, cells: Object.fromEntries(head.map((h, k) => [h, cells[k]])) as RawRow["cells"] }));
    const imported = await imports.commitImport(a, oran.id, { examId: exam.id, fileName: "check.xlsx", rows, skipped: 0 });
    expect("imported question live", imported.questions === 1 && (await inCatalog()) === 3);
    await imports.undoImport(a, oran.id, imported.importId);
    expect("undo: gone again", (await inCatalog()) === 2);

    console.log("No draft left");
    expect("no draft in the whole database (migration)", (await prisma.question.count({ where: { status: "DRAFT" } })) === 0);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
    expect("cleanup: nothing left", (await prisma.module.count({ where: { name: { startsWith: PREFIX } } })) === 0 && (await prisma.user.count({ where: { email: { startsWith: EMAIL_PREFIX } } })) === 0);
  }
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network.
  // Users first: their sessions point to the exams and questions.
  const userIds = (await prisma.user.findMany({ where: { email: { startsWith: EMAIL_PREFIX, endsWith: EMAIL_DOMAIN } }, select: { id: true } })).map((u) => u.id);
  if (userIds.length > 0) await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  await prisma.questionImport.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.question.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.clinicalCase.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll direct publish checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
