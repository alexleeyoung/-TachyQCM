// Admin question editor checks: npm run admin-questions:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script builds its own fixture (two
// temporary modules in Alger 3A, an exam, courses), then checks create (append, course of
// the exam's module only, sub admin drafts), publish (`Exam.publishedAt` once), the
// editor data, the optimistic lock, the correction change of an answered question (no
// regrade), ownership, duplicates (pg_trgm), soft delete, audit rows with their faculty,
// and that another faculty's URL reaches nothing. It deletes everything it created.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { emptyForm, type OptionDraft, type QuestionFormValues } from "@/lib/admin/question-form";
import { prisma } from "@/lib/prisma";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as exams from "@/server/admin/exams";
import * as questions from "@/server/admin/questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check questions – ";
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

function values(patch: Partial<QuestionFormValues>) {
  return questionFieldsSchema.parse({ ...emptyForm(), ...patch });
}

type Actor = questions.Actor;

async function fixture(yearId: string) {
  const m = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  const other = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}autre`, sortOrder: 1000 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}insuffisance` }, select: { id: true } });
  const course2 = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}hta`, sortOrder: 1 }, select: { id: true } });
  const outside = await prisma.course.create({ data: { moduleId: other.id, name: `${PREFIX}ailleurs` }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2001, period: "P1" }, select: { id: true } });
  return { examId: exam.id, courseId: course.id, course2Id: course2.id, outsideId: outside.id };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

const STATEMENT = "Concernant l'insuffisance cardiaque gauche chronique, quels sont les signes cliniques ?";

async function checkCreate(admin: Actor, sub: Actor | null, f: Fixture) {
  console.log("Create, publish, append");
  const publishedAt = async () => (await prisma.exam.findUniqueOrThrow({ where: { id: f.examId }, select: { publishedAt: true } })).publishedAt;

  const q1 = await questions.createQuestion(admin, facultyId, f.examId, values({ courseId: f.courseId, statement: STATEMENT, options: opts(["Dyspnée", true], ["Fièvre"]) }));
  expect("QCM draft created", q1.ok && !q1.published);
  if (!q1.ok) throw new Error("create failed");
  expect("a draft leaves publishedAt empty", (await publishedAt()) === null);

  expect(
    "course of another module refused",
    await refused(questions.createQuestion(admin, facultyId, f.examId, values({ courseId: f.outsideId, statement: STATEMENT, options: opts(["A", true], ["B"]) })), "module de l'examen"),
  );

  const first = new Date("2026-11-01T10:00:00Z");
  const q2 = await questions.createQuestion(admin, facultyId, f.examId, values({ type: "QROC", courseId: f.course2Id, statement: "Quel peptide oriente vers une insuffisance cardiaque ?", answerText: "Le BNP", status: "PUBLISHED" }), first);
  expect("published QROC created", q2.ok && q2.published);
  expect("first publish sets publishedAt", (await publishedAt())?.getTime() === first.getTime());
  const q3 = await questions.createQuestion(admin, facultyId, f.examId, values({ type: "QCS", courseId: f.courseId, statement: "Quel est le traitement de première intention ?", options: opts(["IEC", true], ["AINS"]), status: "PUBLISHED" }), new Date("2026-11-20T10:00:00Z"));
  expect("a second publish keeps publishedAt", q3.ok && (await publishedAt())?.getTime() === first.getTime());
  if (!q2.ok || !q3.ok) throw new Error("create failed");

  const rows = await prisma.question.findMany({ where: { examId: f.examId }, orderBy: { position: "asc" }, select: { id: true, position: true, options: { select: { label: true } } } });
  expect("appended at the end (positions 1, 2, 3)", rows.map((r) => r.position).join() === "1,2,3");
  expect("QROC stored without options", rows.find((r) => r.id === q2.id)?.options.length === 0);

  const audits = await prisma.auditLog.findMany({ where: { entityType: "question", entityId: { in: [q1.id, q2.id] }, createdAt: { gte: startedAt } }, select: { action: true, facultyId: true, after: true } });
  expect("CREATE + PUBLISH audit rows, all with the faculty", audits.length === 3 && audits.every((a) => a.facultyId === facultyId), `${audits.length} rows`);
  expect("CREATE row stores the options", JSON.stringify(audits).includes("Dyspnée"));

  let subQuestion: string | null = null;
  if (sub) {
    const s = await questions.createQuestion(sub, facultyId, f.examId, values({ courseId: f.courseId, statement: "Question d'un sous-admin, assez longue.", options: opts(["A", true], ["B"]), status: "PUBLISHED" }));
    const stored = s.ok ? await prisma.question.findUnique({ where: { id: s.id }, select: { status: true } }) : null;
    expect("a sub admin's question stays a draft", stored?.status === "DRAFT");
    subQuestion = s.ok ? s.id : null;
  }
  return { q1: q1.id, q2: q2.id, q3: q3.id, subQuestion };
}

async function checkEditor(admin: Actor, f: Fixture, ids: { q1: string; q2: string; q3: string }) {
  console.log("Editor data");
  const created = await questions.getNewQuestionEditor(admin, facultyId, f.examId);
  const count = await prisma.question.count({ where: { examId: f.examId, deletedAt: null } });
  expect("new form: exam counts and the module's courses (most used first)", created?.exam.questionsCount === count && created.courses[0]?.id === f.courseId && created.courses.length === 2);
  expect("new form: admin may publish and create courses", created?.canPublish === true && created.canCreateCourse === true);
  expect("student label has no city", created?.exam.studentLabel === `${PREFIX}module 2001 · P1 · Externat`, created?.exam.studentLabel);

  const edit = await questions.getQuestionForEdit(admin, facultyId, ids.q1);
  expect("edit: number, next question and values", edit?.question?.number === 1 && edit.question.nextQuestionId === ids.q2 && edit.question.values.options[0].isCorrect);
  expect("edit: QROC model answer loaded", (await questions.getQuestionForEdit(admin, facultyId, ids.q2))?.question?.values.answerText === "Le BNP");
}

async function checkUpdate(admin: Actor, sub: Actor | null, f: Fixture, ids: { q1: string; q3: string; subQuestion: string | null }, studentId: string, yearId: string) {
  console.log("Update, lock, correction change");
  const loaded = await questions.getQuestionForEdit(admin, facultyId, ids.q3);
  if (!loaded?.question) throw new Error("q3 not loaded");
  const version = new Date(loaded.question.updatedAt);
  const base = { ...loaded.question.values, statement: "Quel est le traitement de première intention, en 2024 ?" };

  const ok = await questions.updateQuestion(admin, facultyId, ids.q3, questionFieldsSchema.parse(base), version, false);
  expect("text edit saved", ok.ok);
  const stale = await questions.updateQuestion(admin, facultyId, ids.q3, questionFieldsSchema.parse(base), version, false);
  expect("stale version refused", !stale.ok && stale.reason === "stale");
  if (!ok.ok) throw new Error("update failed");

  // A student answered it (A, correct): changing the correction asks first, never regrades
  const session = await prisma.studySession.create({
    data: {
      userId: studentId,
      facultyYearId: yearId,
      name: `${PREFIX}session`,
      mode: "BY_EXAM",
      questionsCount: 1,
      questions: { create: { questionId: ids.q3, position: 1, selectedOptions: ["A"], isCorrect: true, answeredAt: new Date() } },
    },
    select: { id: true },
  });
  const swapped = questionFieldsSchema.parse({ ...base, options: opts(["IEC"], ["AINS", true]) });
  const asks = await questions.updateQuestion(admin, facultyId, ids.q3, swapped, new Date(ok.updatedAt), false);
  expect("correction change of an answered question asks first", !asks.ok && asks.reason === "confirm-correction" && asks.answers === 1);
  const confirmed = await questions.updateQuestion(admin, facultyId, ids.q3, swapped, new Date(ok.updatedAt), true);
  expect("confirmed correction change saved", confirmed.ok);
  const answer = await prisma.sessionQuestion.findUnique({ where: { sessionId_questionId: { sessionId: session.id, questionId: ids.q3 } }, select: { isCorrect: true } });
  expect("past answer keeps its grade (no regrade)", answer?.isCorrect === true);
  const options = await prisma.option.findMany({ where: { questionId: ids.q3 }, orderBy: { label: "asc" }, select: { label: true, isCorrect: true } });
  expect("new correction stored", options.map((o) => `${o.label}${o.isCorrect ? "✓" : ""}`).join() === "A,B✓");
  const audit = await prisma.auditLog.findFirst({ where: { entityType: "question", entityId: ids.q3, action: "UPDATE", createdAt: { gte: startedAt } }, orderBy: { createdAt: "desc" }, select: { before: true, after: true, facultyId: true } });
  expect("UPDATE audit has before / after options and the faculty", JSON.stringify(audit?.before).includes('"isCorrect":true') && JSON.stringify(audit?.after).includes("AINS") && audit?.facultyId === facultyId);

  expect(
    "course outside the module refused on edit",
    await refused(questions.updateQuestion(admin, facultyId, ids.q3, { ...swapped, courseId: f.outsideId }, new Date(confirmed.ok ? confirmed.updatedAt : 0), true), "module de l'examen"),
  );

  if (sub) {
    const adminQ = await questions.getQuestionForEdit(sub, facultyId, ids.q1);
    expect("sub admin: someone else's question is read-only", adminQ?.canEdit === false && adminQ.canPublish === false);
    expect("sub admin: can't save it", await refused(questions.updateQuestion(sub, facultyId, ids.q1, questionFieldsSchema.parse(adminQ!.question!.values), new Date(adminQ!.question!.updatedAt), false), "tes propres"));
    expect("sub admin: can't delete it", await refused(questions.softDeleteQuestion(sub, facultyId, ids.q1), "tes propres"));
    if (ids.subQuestion) {
      const own = await questions.getQuestionForEdit(sub, facultyId, ids.subQuestion);
      const saved = await questions.updateQuestion(sub, facultyId, ids.subQuestion, questionFieldsSchema.parse({ ...own!.question!.values, status: "PUBLISHED" }), new Date(own!.question!.updatedAt), false);
      const status = (await prisma.question.findUnique({ where: { id: ids.subQuestion }, select: { status: true } }))?.status;
      expect("sub admin: edits their own, can't publish it", saved.ok && status === "DRAFT");
    }
  }
}

async function checkSimilarAndScope(admin: Actor, f: Fixture, ids: { q1: string }) {
  console.log("Duplicates, other faculty");
  const near = "Concernant l'insuffisance cardiaque gauche chronique, quels sont les signes ?";
  const found = await questions.findSimilarQuestions(facultyId, f.examId, near);
  expect("similar statement found in the module", found.some((s) => s.id === ids.q1) && found.length <= 3, found.map((s) => s.score.toFixed(2)).join());
  expect("the question itself is excluded", !(await questions.findSimilarQuestions(facultyId, f.examId, near, ids.q1)).some((s) => s.id === ids.q1));
  expect("short statements are not compared", (await questions.findSimilarQuestions(facultyId, f.examId, "Concernant l'insuffisance")).length === 0);

  if (!otherFacultyId) return console.log("  (other faculty skipped: no Oran faculty on this branch)");
  const v = values({ courseId: f.courseId, statement: STATEMENT, options: opts(["A", true], ["B"]) });
  expect("other faculty: can't create in the exam", await refused(questions.createQuestion(admin, otherFacultyId, f.examId, v), "Introuvable"));
  expect("other faculty: editor finds nothing", (await questions.getNewQuestionEditor(admin, otherFacultyId, f.examId)) === null && (await questions.getQuestionForEdit(admin, otherFacultyId, ids.q1)) === null);
  expect("other faculty: can't update or delete", (await refused(questions.updateQuestion(admin, otherFacultyId, ids.q1, v, new Date(), true), "Introuvable")) && (await refused(questions.softDeleteQuestion(admin, otherFacultyId, ids.q1), "Introuvable")));
  expect("other faculty: duplicate search refused", await refused(questions.findSimilarQuestions(otherFacultyId, f.examId, near), "Introuvable"));
}

async function checkDelete(admin: Actor, f: Fixture, ids: { q1: string }) {
  console.log("Soft delete");
  const result = await questions.softDeleteQuestion(admin, facultyId, ids.q1);
  const row = await prisma.question.findUnique({ where: { id: ids.q1 }, select: { deletedAt: true } });
  expect("soft-deleted (row kept)", row?.deletedAt !== null && result.wasPublished === false);
  expect("editor no longer opens it", (await questions.getQuestionForEdit(admin, facultyId, ids.q1)) === null);
  const outline = await exams.getExamOutline(facultyId, f.examId);
  expect("exam outline hides it and counts it as deleted", outline?.exam.deleted === 1 && !JSON.stringify(outline.items).includes(ids.q1));
  expect("deleting twice is refused", await refused(questions.softDeleteQuestion(admin, facultyId, ids.q1), "Introuvable"));
  const audit = await prisma.auditLog.count({ where: { entityType: "question", entityId: ids.q1, action: "DELETE", facultyId, createdAt: { gte: startedAt } } });
  expect("DELETE audit row with the faculty", audit === 1);
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  await prisma.studySession.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "question", entityId: { in: questionIds } } });
}

async function main() {
  const [admin, sub, student] = await Promise.all([
    prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findFirst({ where: { role: "SUB_ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findFirst({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } }),
  ]);
  if (!admin || !student) throw new Error("No seeded admin / student: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger) throw new Error("No Alger faculty: run `npm run seed:demo` first");
  facultyId = alger.id;
  otherFacultyId = oran?.id ?? "";
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(); // leftovers of a crashed run
  try {
    const f = await fixture(year.id);
    const ids = await checkCreate(admin, sub, f);
    await checkEditor(admin, f, ids);
    await checkUpdate(admin, sub, f, ids, student.id, year.id);
    await checkSimilarAndScope(admin, f, ids);
    await checkDelete(admin, f, ids);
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
    console.log(failures === 0 ? "\nAll admin questions checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
