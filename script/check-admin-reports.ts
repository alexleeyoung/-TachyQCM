// Reports inbox checks: npm run admin-reports:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script builds its own fixture in Alger 3A
// (a temporary module, exam and three published questions, reports from seeded students,
// 20 answers in temporary sessions for the "suspect" rule), then checks grouping and
// priority, filters, the faculty scope, fix (with the "Merci" emails, through a fake
// sender), reject with a note, a report arriving meanwhile, ownership, the suspect list and
// "Correction vérifiée", the home and card counts. It deletes everything it created.
// Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { emptyForm, type OptionDraft, type QuestionFormValues } from "@/lib/admin/question-form";
import { reportStateFromParams, type ReportTab } from "@/lib/admin/reports";
import { prisma } from "@/lib/prisma";
import type { Params } from "@/lib/sessions/url";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import { getFacultyCards } from "@/server/admin/faculties";
import * as questions from "@/server/admin/questions";
import * as reports from "@/server/admin/reports";
import { getAdminHomeData } from "@/server/staff";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check reports – ";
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

type Actor = questions.Actor;

const opts = (...rows: [string, boolean?][]): OptionDraft[] => rows.map(([text, isCorrect = false]) => ({ text, isCorrect }));
const values = (patch: Partial<QuestionFormValues>) => questionFieldsSchema.parse({ ...emptyForm(), ...patch });

async function list(faculty: string, tab: ReportTab, params: Params) {
  return reports.listReportGroups(faculty, tab, reportStateFromParams(params));
}

async function fixture(yearId: string, admin: Actor, students: string[]) {
  const m = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}cours` }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2003, period: "P1" }, select: { id: true } });
  const make = async (patch: Partial<QuestionFormValues>) => {
    const r = await questions.createQuestion(
      admin,
      facultyId,
      exam.id,
      values({ courseId: course.id, status: "PUBLISHED", explanation: "Car.", options: opts(["Oui", true], ["Non"], ["Peut-être"]), ...patch }),
      new Date(),
    );
    if (!r.ok) throw new Error("create failed");
    return r.id;
  };
  const q1 = await make({ statement: `${PREFIX}Question avec une réponse fausse signalée ?` });
  const q2 = await make({ statement: `${PREFIX}Question avec des fautes de frappe ?` });
  const q3 = await make({ statement: `${PREFIX}Question que les étudiants ratent tous de la même façon ?` });

  // q1: two "wrong answer" and one typo (3 students); q2: three typos (3 students)
  const [s1, s2, s3] = students;
  await prisma.questionReport.createMany({
    data: [
      { userId: s1, questionId: q1, reason: "WRONG_ANSWER", message: "La réponse B est juste selon le cours." },
      { userId: s2, questionId: q1, reason: "WRONG_ANSWER" },
      { userId: s3, questionId: q1, reason: "TYPO", createdAt: new Date(Date.now() - 3_600_000) },
      { userId: s1, questionId: q2, reason: "TYPO" },
      { userId: s2, questionId: q2, reason: "TYPO" },
      { userId: s3, questionId: q2, reason: "TYPO" },
    ],
  });

  // q3: 20 answers, 13 chose B (65 %) although A is the correct one
  const sessions = await prisma.studySession.createManyAndReturn({
    data: Array.from({ length: 20 }, (_, i) => ({ userId: s1, facultyYearId: yearId, name: `${PREFIX}session ${i}`, mode: "BY_QCM" as const, questionsCount: 1 })),
    select: { id: true },
  });
  await prisma.sessionQuestion.createMany({
    data: sessions.map((s, i) => ({
      sessionId: s.id,
      questionId: q3,
      position: 1,
      selectedOptions: [i < 13 ? "B" : "A"],
      isCorrect: i >= 13,
      answeredAt: new Date(),
    })),
  });
  return { moduleId: m.id, examId: exam.id, q1, q2, q3 };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function checkList(f: Fixture) {
  console.log("Grouping, priority and filters");
  const open = await list(facultyId, "open", { module: f.moduleId });
  expect("one item per question", open.groups.length === 2 && open.total === 2, String(open.groups.length));
  const [first, second] = open.groups;
  expect("wrong-answer reports first", first?.questionId === f.q1 && second?.questionId === f.q2);
  expect("reasons counted per question", first?.count === 3 && first.reasons.WRONG_ANSWER === 2 && first.reasons.TYPO === 1, JSON.stringify(first?.reasons));
  expect("label, number and author", first?.examAdminLabel.endsWith("2003 · P1") === true && first.number === 1 && second?.number === 2 && first.authorName !== null);
  expect("reason filter", (await list(facultyId, "open", { module: f.moduleId, reason: "WRONG_ANSWER" })).groups.map((g) => g.questionId).join() === f.q1);
  expect("search filter", (await list(facultyId, "open", { q: "fautes de frappe" })).groups.some((g) => g.questionId === f.q2));
  expect("exam type filter", (await list(facultyId, "open", { module: f.moduleId, kind: "RESIDANAT" })).groups.length === 0);
  if (otherFacultyId) {
    expect("Oran never lists Alger's reports", (await list(otherFacultyId, "open", { q: PREFIX.trim() })).groups.length === 0);
    expect("Oran can't open Alger's question", (await reports.getReportGroup(otherFacultyId, f.q1)) === null);
  }

  const detail = await reports.getReportGroup(facultyId, f.q1);
  expect("detail: every report, newest first, with its message", detail?.reports.length === 3 && detail.reports.some((r) => r.message?.includes("B est juste")) === true);
  expect("detail: the correction as stored", detail?.values.options[0]?.isCorrect === true && detail.values.explanation === "Car.");
  expect("detail: no statistics without answers", detail?.optionStats === null);
}

async function checkClose(admin: Actor, sub: Actor | null, f: Fixture) {
  console.log("Fix, reject, scope");
  const counts = await reports.getReportTabCounts(facultyId);
  const home = await getAdminHomeData(facultyId);
  const card = async () => (await getFacultyCards()).cards.find((c) => c.id === facultyId)!;
  const cardBefore = await card();
  expect("card: open and wrong-answer reports", cardBefore.openReports >= 6 && cardBefore.wrongAnswerReports >= 2);

  const detail = (await reports.getReportGroup(facultyId, f.q1))!;
  const reportIds = detail.reports.map((r) => r.id);
  if (otherFacultyId) expect("closing from Oran refused", await refused(reports.closeReports(admin, otherFacultyId, { questionId: f.q1, reportIds, status: "FIXED" }), "Introuvable"));
  if (sub) expect("a sub admin can't close reports of someone else's question", await refused(reports.closeReports(sub, facultyId, { questionId: f.q1, reportIds, status: "FIXED" }), "tes propres"));
  if (sub) expect("a sub admin's inbox has only their questions", (await reports.listReportGroups(facultyId, "open", reportStateFromParams({ module: f.moduleId }), { ownerId: sub.id })).groups.length === 0);

  const sent: string[] = [];
  const fixed = await reports.closeReports(
    admin,
    facultyId,
    { questionId: f.q1, reportIds, status: "FIXED" },
    { send: async (to) => void sent.push(to), allowThanks: async () => true },
  );
  expect("Corrigé closes every report of the question", fixed.closed === 3);
  expect("one Merci email per reporter", fixed.thanked === 3 && new Set(sent).size === 3, String(sent.length));
  const rows = await prisma.questionReport.findMany({ where: { questionId: f.q1 }, select: { status: true, handledById: true, handledAt: true } });
  expect("…FIXED, by the admin, with a date", rows.every((r) => r.status === "FIXED" && r.handledById === admin.id && r.handledAt !== null));
  const audits = await prisma.auditLog.findMany({ where: { entityType: "question_report", entityId: f.q1, createdAt: { gte: startedAt } }, select: { facultyId: true, after: true } });
  expect("one audit row for the action, with the faculty", audits.length === 1 && audits[0].facultyId === facultyId);
  expect("closing twice refused", await refused(reports.closeReports(admin, facultyId, { questionId: f.q1, reportIds, status: "FIXED" }), "déjà été traités"));
  expect("out of Ouverts, in Corrigés", !(await list(facultyId, "open", { module: f.moduleId })).groups.some((g) => g.questionId === f.q1));
  const done = (await list(facultyId, "fixed", { module: f.moduleId })).groups.find((g) => g.questionId === f.q1);
  expect("…with who closed it", done?.count === 3 && done.handledByName !== null && done.handledAt !== null);

  // q2: the admin saw two reports; the third arrives meanwhile and stays open
  const seen = (await reports.getReportGroup(facultyId, f.q2))!.reports.slice(0, 2).map((r) => r.id);
  const rejected = await reports.closeReports(
    admin,
    facultyId,
    { questionId: f.q2, reportIds: seen, status: "REJECTED", note: "Conforme au cours du Pr X." },
    { send: async () => void sent.push("rejected"), allowThanks: async () => true },
  );
  expect("Rejeter closes the reports the admin saw", rejected.closed === 2 && rejected.thanked === 0 && !sent.includes("rejected"));
  const stillOpen = (await list(facultyId, "open", { module: f.moduleId })).groups.find((g) => g.questionId === f.q2);
  expect("a report arriving meanwhile stays open", stillOpen?.count === 1);
  const q2 = (await reports.getReportGroup(facultyId, f.q2))!;
  expect("the rejection note is kept in the history", q2.closures.some((c) => c.kind === "REJECTED" && c.note === "Conforme au cours du Pr X." && c.count === 2));

  const after = await reports.getReportTabCounts(facultyId);
  expect("Ouverts count drops by one question", after.open === counts.open - 1, `${counts.open} → ${after.open}`);
  expect("home count drops by 5 reports", (await getAdminHomeData(facultyId)).reports === home.reports - 5);
  const cardAfter = await card();
  expect("card counts drop", cardAfter.openReports === cardBefore.openReports - 5 && cardAfter.wrongAnswerReports === cardBefore.wrongAnswerReports - 2);
}

async function checkSuspect(admin: Actor, f: Fixture) {
  console.log("Suspect questions (G5)");
  const suspects = await list(facultyId, "suspect", { module: f.moduleId });
  const s = suspects.groups.find((g) => g.questionId === f.q3);
  expect("listed: 65 % chose B, marked wrong", s?.suspect?.label === "B" && s.suspect.share === 65 && s.suspect.total === 20, JSON.stringify(s?.suspect));
  expect("q1 / q2 are not suspect", suspects.groups.length === 1);
  const detail = await reports.getReportGroup(facultyId, f.q3);
  expect("detail: statistics of every answer and the warning", detail?.optionStats?.byLabel.B === 65 && detail.suspect?.label === "B");
  const before = (await reports.getReportTabCounts(facultyId)).suspect;

  await reports.markCorrectionChecked(admin, facultyId, f.q3, detail!.suspect);
  expect("Correction vérifiée hides it", !(await list(facultyId, "suspect", { module: f.moduleId })).groups.some((g) => g.questionId === f.q3));
  expect("…and the count drops", (await reports.getReportTabCounts(facultyId)).suspect === before - 1);
  expect("…kept in the history", (await reports.getReportGroup(facultyId, f.q3))?.closures.some((c) => c.kind === "CHECKED") === true);

  // Editing the question again brings it back if students still choose B
  await prisma.question.update({ where: { id: f.q3 }, data: { explanation: "Car, vraiment." } });
  expect("back after an edit", (await list(facultyId, "suspect", { module: f.moduleId })).groups.some((g) => g.questionId === f.q3));
  // Correcting the answer key (B right) removes it for good
  await prisma.option.updateMany({ where: { questionId: f.q3, label: "B" }, data: { isCorrect: true } });
  expect("gone once B is marked correct", !(await list(facultyId, "suspect", { module: f.moduleId })).groups.some((g) => g.questionId === f.q3));
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  await prisma.studySession.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.questionReport.deleteMany({ where: { questionId: { in: questionIds } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: questionIds } } });
}

async function main() {
  const [admin, sub, students] = await Promise.all([
    prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findFirst({ where: { role: "SUB_ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findMany({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, orderBy: { email: "asc" }, take: 3, select: { id: true } }),
  ]);
  if (!admin || students.length < 3) throw new Error("No seeded admin / students: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger) throw new Error("No Alger faculty: run `npm run seed:demo` first");
  facultyId = alger.id;
  otherFacultyId = oran?.id ?? "";
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(); // leftovers of a crashed run
  try {
    const f = await fixture(year.id, admin, students.map((s) => s.id));
    await checkList(f);
    await checkClose(admin, sub, f);
    await checkSuspect(admin, f);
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
    console.log(failures === 0 ? "\nAll admin reports checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
