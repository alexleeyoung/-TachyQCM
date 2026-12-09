// Sub admin reports checks (workspace part 3): npm run redaction-3:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Builds its own fixture in Alger 3A: two temporary sub admins assigned to
// Alger, a temporary module / exam, one published question by each, reports from seeded
// students. Checks: each sub admin sees and closes only their own (other ids refused),
// `author=` ignored, "Merci" emails through a fake sender, a sub admin's rejection without a
// note refused (with one: kept in the history the admin reads), escalation (R2) visible and
// first in the admin inbox and its "Escaladés" filter, cleared by the next decision, the
// per-faculty sidebar badge. Deletes everything it created.
// Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { emptyForm, type QuestionFormValues } from "@/lib/admin/question-form";
import { REJECT_NOTE_REQUIRED, reportStateFromParams, type ReportTab } from "@/lib/admin/reports";
import { prisma } from "@/lib/prisma";
import type { Params } from "@/lib/sessions/url";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as questions from "@/server/admin/questions";
import * as reports from "@/server/admin/reports";
import { getStaffCounts } from "@/server/staff";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check redaction 3 – ";
const EMAIL_PREFIX = "check-redaction-3-";
const EMAIL_DOMAIN = "@tachyqcm.test";
const ESCALATE_NOTE = "Je ne suis pas sûr : le cours de 2023 donne aussi C.";
let failures = 0;
let facultyId = "";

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

const values = (courseId: string, statement: string, patch: Partial<QuestionFormValues> = {}) =>
  questionFieldsSchema.parse({ ...emptyForm(), courseId, statement, options: [{ text: "Oui", isCorrect: true }, { text: "Non", isCorrect: false }], ...patch });

async function createSubAdmin(tag: string): Promise<Actor> {
  return prisma.user.create({
    data: { email: `${EMAIL_PREFIX}${tag}${EMAIL_DOMAIN}`, name: `Check ${tag}`, role: "SUB_ADMIN", staffFaculties: { create: [{ facultyId }] } },
    select: { id: true, role: true },
  });
}

async function list(tab: ReportTab, params: Params, ownerId: string | null = null) {
  return reports.listReportGroups(facultyId, tab, reportStateFromParams(params), { ownerId });
}

const ids = (l: { groups: { questionId: string }[] }) => l.groups.map((g) => g.questionId);

async function fixture(yearId: string, subA: Actor, subB: Actor, students: string[]) {
  const m = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}cours` }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2002, period: "P1" }, select: { id: true } });
  const make = async (author: Actor, statement: string) => {
    const r = await questions.createQuestion(author, facultyId, exam.id, values(course.id, `${PREFIX}${statement}`), new Date());
    if (!r.ok) throw new Error("question not created");
    return r.id;
  };
  const qa1 = await make(subA, "Question de A avec une réponse fausse ?");
  const qa2 = await make(subA, "Question de A avec une faute ?");
  const qb = await make(subB, "Question de B signalée ?");
  // Published by an admin (students only see published questions)
  await prisma.question.updateMany({ where: { id: { in: [qa1, qa2, qb] } }, data: { status: "PUBLISHED" } });
  const [s1, s2, s3] = students;
  await prisma.questionReport.createMany({
    data: [
      { userId: s1, questionId: qa1, reason: "WRONG_ANSWER", message: "C est juste aussi." },
      { userId: s2, questionId: qa1, reason: "WRONG_ANSWER" },
      { userId: s3, questionId: qa2, reason: "TYPO" },
      { userId: s1, questionId: qb, reason: "TYPO" },
    ],
  });
  return { moduleId: m.id, qa1, qa2, qb };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function checkScope(subA: Actor, subB: Actor, f: Fixture) {
  console.log("Each sub admin sees only their own questions");
  const a = await list("open", { module: f.moduleId }, subA.id);
  const b = await list("open", { module: f.moduleId }, subB.id);
  expect("A sees their two questions", ids(a).sort().join() === [f.qa1, f.qa2].sort().join(), ids(a).join());
  expect("B sees their one question", ids(b).join() === f.qb);
  expect("author= in the URL changes nothing", ids(await list("open", { module: f.moduleId, author: subB.id }, subA.id)).length === 2);
  const counts = await reports.getReportTabCounts(facultyId, { ownerId: subA.id });
  expect("A's open count", counts.open >= 2);
  expect("A can't open B's question", (await reports.getReportGroup(facultyId, f.qb, { ownerId: subA.id })) === null);
  const bIds = (await reports.getReportGroup(facultyId, f.qb))!.reports.map((r) => r.id);
  expect("A can't close B's reports", await refused(reports.closeReports(subA, facultyId, { questionId: f.qb, reportIds: bIds, status: "FIXED" }), "tes propres"));
  expect("A can't escalate B's question", await refused(reports.escalateReports(subA, facultyId, f.qb, ESCALATE_NOTE), "tes propres"));

  const staff = await getStaffCounts(subA.id, "SUB_ADMIN");
  expect("sidebar badge per faculty (A: 3 open reports here)", staff.reportsByFaculty.alger === 3, JSON.stringify(staff.reportsByFaculty));
}

async function checkDecisions(admin: Actor, subA: Actor, f: Fixture) {
  console.log("Fix and reject by a sub admin");
  const sent: string[] = [];
  const reportIds = (await reports.getReportGroup(facultyId, f.qa1, { ownerId: subA.id }))!.reports.map((r) => r.id);

  // Escalation first (R2), on qa1
  await reports.escalateReports(subA, facultyId, f.qa1, ESCALATE_NOTE);
  const adminOpen = await list("open", {});
  expect("escalated question first in the admin inbox", adminOpen.groups[0]?.questionId === f.qa1, adminOpen.groups[0]?.questionId);
  expect("…with the note and who asked", adminOpen.groups[0]?.escalation?.note === ESCALATE_NOTE && adminOpen.groups[0].escalation.byName === "Check a");
  expect("Escaladés filter", ids(await list("open", { escalated: "yes", module: f.moduleId })).join() === f.qa1);
  expect("reports stay open", (await prisma.questionReport.count({ where: { questionId: f.qa1, status: "OPEN" } })) === 2);
  const detail = await reports.getReportGroup(facultyId, f.qa1);
  expect("admin detail shows the escalation", detail?.escalation?.note === ESCALATE_NOTE && detail.closures[0]?.kind === "ESCALATED");
  expect("escalating twice refused", await refused(reports.escalateReports(subA, facultyId, f.qa1, ESCALATE_NOTE), "déjà demandé"));
  expect("the sub admin's inbox shows the Escaladé tag", (await list("open", { module: f.moduleId }, subA.id)).groups.find((g) => g.questionId === f.qa1)?.escalation?.note === ESCALATE_NOTE);

  // A fixes qa1: Merci emails, escalation cleared
  const fixed = await reports.closeReports(subA, facultyId, { questionId: f.qa1, reportIds, status: "FIXED" }, { send: async (to) => void sent.push(to), allowThanks: async () => true });
  expect("A closes their own reports", fixed.closed === 2);
  expect("one Merci email per reporter", fixed.thanked === 2 && new Set(sent).size === 2, String(sent.length));
  expect("escalation cleared by the decision", ids(await list("open", { escalated: "yes", module: f.moduleId })).length === 0);
  const history = (await reports.getReportGroup(facultyId, f.qa1))!;
  expect("admin history shows A's fix", history.closures[0]?.kind === "FIXED" && history.closures[0].actorName === "Check a" && history.escalation === null);

  // Reject without a note: refused for a sub admin, allowed for an admin
  const qa2Ids = (await reports.getReportGroup(facultyId, f.qa2, { ownerId: subA.id }))!.reports.map((r) => r.id);
  expect("sub admin rejection without a note refused", await refused(reports.closeReports(subA, facultyId, { questionId: f.qa2, reportIds: qa2Ids, status: "REJECTED", note: "  " }), REJECT_NOTE_REQUIRED));
  const rejected = await reports.closeReports(subA, facultyId, { questionId: f.qa2, reportIds: qa2Ids, status: "REJECTED", note: "Faute déjà corrigée." });
  expect("…accepted with a note", rejected.closed === 1);
  const audit = await prisma.auditLog.findFirst({
    where: { entityType: "question_report", entityId: f.qa2, actorId: subA.id },
    select: { facultyId: true, after: true },
  });
  expect("audit row with the note and the faculty", audit?.facultyId === facultyId && (audit.after as { note?: string }).note === "Faute déjà corrigée.");
  const qbIds = (await reports.getReportGroup(facultyId, f.qb))!.reports.map((r) => r.id);
  expect("an admin may still reject without a note", (await reports.closeReports(admin, facultyId, { questionId: f.qb, reportIds: qbIds, status: "REJECTED", note: "" })).closed === 1);
  expect("nothing left to escalate", await refused(reports.escalateReports(subA, facultyId, f.qa2, ESCALATE_NOTE), "plus ouverts"));
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  await prisma.questionReport.deleteMany({ where: { questionId: { in: questionIds } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: questionIds } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: EMAIL_PREFIX, endsWith: EMAIL_DOMAIN } } });
}

async function main() {
  const [admin, students, alger] = await Promise.all([
    prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findMany({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, orderBy: { email: "asc" }, take: 3, select: { id: true } }),
    prisma.faculty.findUnique({ where: { slug: "alger" }, select: { id: true } }),
  ]);
  if (!admin || students.length < 3 || !alger) throw new Error("No seeded admin / students / Alger: run `npm run seed:demo` first");
  facultyId = alger.id;
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(); // leftovers of a crashed run
  try {
    const [subA, subB] = [await createSubAdmin("a"), await createSubAdmin("b")];
    const f = await fixture(year.id, subA, subB, students.map((s) => s.id));
    await checkScope(subA, subB, f);
    await checkDecisions(admin, subA, f);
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
    console.log(failures === 0 ? "\nAll redaction part 3 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
