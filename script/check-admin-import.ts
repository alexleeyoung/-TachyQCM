// Admin bulk import checks: npm run admin-import:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script builds its own fixture (a
// temporary module in Alger 3A with courses and an exam holding one question), then imports
// the template as a real .xlsx: preview, unknown course created, refusal of a file with
// errors, commit as drafts (positions appended, audit rows, history), export round trip,
// near-duplicate warnings, import and publish (`Exam.publishedAt`), undo (24 h, answered
// questions, twice), and Oran's scope. It deletes everything it created. Runs tsx with
// `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { examToTable, TEMPLATE_EXAMPLE, type ExportItem } from "@/lib/admin/import/export";
import type { RawRow } from "@/lib/admin/import/parse";
import { emptyForm } from "@/lib/admin/question-form";
import { prisma } from "@/lib/prisma";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as imports from "@/server/admin/import";
import { tableToXlsx } from "@/server/admin/import-file";
import * as questions from "@/server/admin/questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check import – ";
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

/** The template with the fixture's course names (prefixed, so they never match seeded ones). */
const ITEMS: ExportItem[] = TEMPLATE_EXAMPLE.map((item) =>
  item.kind === "question"
    ? { kind: "question", question: { ...item.question, courseName: `${PREFIX}${item.question.courseName}` } }
    : { ...item, questions: item.questions.map((q) => ({ ...q, courseName: `${PREFIX}${q.courseName}` })) },
);
const TABLE = examToTable(ITEMS);
/** Rows of the table as the preview sends them back. */
const ROWS: RawRow[] = TABLE.slice(1).map((cells, i) => ({
  line: i + 2,
  cells: Object.fromEntries(TABLE[0].map((h, k) => [h, cells[k]])) as RawRow["cells"],
}));

async function fixture(yearId: string, admin: Actor) {
  const m = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  // "Hypertension artérielle" is missing on purpose: the preview offers to create it
  const names = ["Insuffisance cardiaque", "Syndrome coronarien aigu"].map((n) => `${PREFIX}${n}`);
  await prisma.course.createMany({ data: names.map((name, i) => ({ moduleId: m.id, name, sortOrder: i })) });
  const course = await prisma.course.findFirstOrThrow({ where: { moduleId: m.id }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2001, period: "P3" }, select: { id: true } });
  const existing = await questions.createQuestion(
    admin,
    facultyId,
    exam.id,
    questionFieldsSchema.parse({ ...emptyForm(), courseId: course.id, statement: `${PREFIX}Question déjà dans l'examen avant l'import.`, options: [{ text: "Oui", isCorrect: true }, { text: "Non", isCorrect: false }] }),
  );
  if (!existing.ok) throw new Error("fixture question failed");
  return { moduleId: m.id, examId: exam.id, existingId: existing.id };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function checkPreview(admin: Actor, f: Fixture) {
  console.log("Preview of a real .xlsx");
  const bytes = await tableToXlsx(TABLE, { readme: true });
  const result = await imports.previewImport(facultyId, f.examId, "modele.xlsx", bytes);
  if (!result.ok) return expect("preview read the file", false, result.error);
  const { preview } = result;
  expect("every row read", preview.rows.length === 5 && preview.headerMessages.length === 0, String(preview.rows.length));
  const unknown = preview.rows.filter((r) => r.issues.some((i) => i.unknownCourse));
  expect("unknown course: 2 rows in error, the rest valid", unknown.length === 2 && preview.summary.errors === 2 && preview.summary.valid === 3);
  expect("file with errors refused, nothing saved", await refused(imports.commitImport(admin, facultyId, { examId: f.examId, fileName: "x.xlsx", rows: ROWS, skipped: 0, publish: false }), "en erreur"));
  expect("…exam unchanged", (await prisma.question.count({ where: { examId: f.examId } })) === 1);

  // "Créer le cours", then the rows are checked again
  await prisma.course.create({ data: { moduleId: f.moduleId, name: `${PREFIX}Hypertension artérielle`, sortOrder: 9 } });
  const again = await imports.checkImportRows(facultyId, f.examId, ROWS);
  expect("after creating the course: 5 valid, 1 case", again.summary.valid === 5 && again.summary.errors === 0 && again.summary.cases === 1);
  const excluded = await imports.checkImportRows(facultyId, f.examId, ROWS.map((r, i) => ({ ...r, excluded: i === 3 })));
  expect("excluding the case's first row breaks the case", excluded.summary.errors === 1 && excluded.rows[4].issues.some((i) => i.column === "enonce_cas"));
}

async function checkCommit(admin: Actor, sub: Actor | null, f: Fixture) {
  console.log("Commit as drafts");
  // Sub admins import drafts only (workspace part 4, checked in redaction-4:check)
  if (sub) expect("sub admin can't import and publish", await refused(imports.commitImport(sub, facultyId, { examId: f.examId, fileName: "x.xlsx", rows: ROWS, skipped: 0, publish: true }), "brouillon"));
  const result = await imports.commitImport(admin, facultyId, { examId: f.examId, fileName: "modele.xlsx", rows: ROWS, skipped: 2, publish: false });
  expect("5 questions, 1 case", result.questions === 5 && result.cases === 1 && !result.published);

  const live = await prisma.question.findMany({ where: { examId: f.examId, deletedAt: null }, select: { id: true, position: true, clinicalCaseId: true, status: true } });
  const kase = await prisma.clinicalCase.findFirstOrThrow({ where: { examId: f.examId }, select: { id: true, position: true } });
  const standalone = live.filter((q) => !q.clinicalCaseId).map((q) => q.position).sort();
  const inCase = live.filter((q) => q.clinicalCaseId === kase.id).map((q) => q.position).sort();
  expect("appended after the existing question: 1, 2, 3, 4 then the case at 5 (1, 2)", standalone.join() === "1,2,3,4" && kase.position === 5 && inCase.join() === "1,2", `${standalone} | ${kase.position} | ${inCase}`);
  expect("all drafts by the admin", live.filter((q) => q.id !== f.existingId).every((q) => q.status === "DRAFT"));

  const imp = await prisma.questionImport.findUniqueOrThrow({ where: { id: result.importId }, select: { questionIds: true, caseIds: true, skippedCount: true, createdById: true } });
  expect("import row: ids, skipped, author", imp.questionIds.length === 5 && imp.caseIds.join() === kase.id && imp.skippedCount === 2 && imp.createdById === admin.id);
  const audits = await prisma.auditLog.groupBy({ by: ["entityType", "action"], where: { facultyId, createdAt: { gte: startedAt }, entityId: { in: [...imp.questionIds, ...imp.caseIds, result.importId] } }, _count: true });
  const count = (type: string, action: string) => audits.find((a) => a.entityType === type && a.action === action)?._count ?? 0;
  expect("audit: CREATE import, 5 questions, 1 case, with the faculty", count("import", "CREATE") === 1 && count("question", "CREATE") === 5 && count("clinical_case", "CREATE") === 1);

  const history = await imports.listImports(facultyId);
  const row = history.find((h) => h.id === result.importId);
  expect("history: first row, undoable", history[0]?.id === result.importId && row?.canUndo === true && row.examLabel.includes("2001") && row.skipped === 2);

  // Export (I6): the exam read back as the import file
  const exported = await imports.getExamExport(facultyId, f.examId);
  const table = exported ? examToTable(exported.items) : [];
  expect("export = existing question + the imported rows, in order", JSON.stringify(table.slice(2)) === JSON.stringify(TABLE.slice(1)) && table.length === 7);

  // Same file again: every row looks like a question of this exam
  const twice = await imports.checkImportRows(facultyId, f.examId, ROWS);
  const similar = twice.rows.filter((r) => r.issues.some((i) => i.message.includes("déjà dans cet examen")));
  expect("re-import: near-duplicate warnings (pg_trgm)", similar.length >= 4 && twice.summary.errors === 0, String(similar.length));
  return result.importId;
}

async function checkPublishAndUndo(admin: Actor, f: Fixture, draftImportId: string, yearId: string) {
  console.log("Import and publish, then undo");
  expect("exam not published yet", (await prisma.exam.findUniqueOrThrow({ where: { id: f.examId }, select: { publishedAt: true } })).publishedAt === null);
  const pub = await imports.commitImport(admin, facultyId, { examId: f.examId, fileName: "publie.csv", rows: ROWS.slice(0, 2), skipped: 0, publish: true });
  const statuses = await prisma.question.findMany({ where: { id: { in: (await prisma.questionImport.findUniqueOrThrow({ where: { id: pub.importId } })).questionIds } }, select: { status: true } });
  const exam = await prisma.exam.findUniqueOrThrow({ where: { id: f.examId }, select: { publishedAt: true } });
  expect("published questions, exam publishedAt set", pub.published && statuses.every((s) => s.status === "PUBLISHED") && exam.publishedAt !== null);
  expect("PUBLISH audit rows", (await prisma.auditLog.count({ where: { action: "PUBLISH", facultyId, createdAt: { gte: startedAt }, entityType: "question" } })) >= 2);

  // A student answered one of the published questions: undo refused
  const imported = await prisma.questionImport.findUniqueOrThrow({ where: { id: pub.importId }, select: { questionIds: true } });
  const session = await prisma.studySession.create({
    data: { userId: admin.id, facultyYearId: yearId, name: `${PREFIX}session`, mode: "BY_EXAM", questionsCount: 1, questions: { create: { questionId: imported.questionIds[0], position: 1, answeredAt: new Date(), isCorrect: true } } },
    select: { id: true },
  });
  expect("undo refused once answered", await refused(imports.undoImport(admin, facultyId, pub.importId), "déjà répondu"));
  await prisma.studySession.delete({ where: { id: session.id } });

  // More than 24 h later: refused
  await prisma.questionImport.update({ where: { id: pub.importId }, data: { createdAt: new Date(Date.now() - 25 * 3600_000) } });
  expect("undo refused after 24 h", await refused(imports.undoImport(admin, facultyId, pub.importId), "24 h"));
  expect("history: no undo after 24 h", (await imports.listImports(facultyId)).find((h) => h.id === pub.importId)?.canUndo === false);

  if (otherFacultyId) {
    expect("Oran: undo of an Alger import refused", await refused(imports.undoImport(admin, otherFacultyId, draftImportId), "Introuvable"));
    expect("Oran: preview into an Alger exam refused", await refused(imports.checkImportRows(otherFacultyId, f.examId, ROWS), "Introuvable"));
    expect("Oran: commit into an Alger exam refused", await refused(imports.commitImport(admin, otherFacultyId, { examId: f.examId, fileName: "x", rows: ROWS, skipped: 0, publish: false }), "Introuvable"));
    expect("Oran's history doesn't list it", !(await imports.listImports(otherFacultyId)).some((h) => h.id === draftImportId));
  }

  const undone = await imports.undoImport(admin, facultyId, draftImportId);
  const draftIds = (await prisma.questionImport.findUniqueOrThrow({ where: { id: draftImportId }, select: { questionIds: true, caseIds: true, undoneAt: true } }));
  const gone = await prisma.question.count({ where: { id: { in: draftIds.questionIds }, deletedAt: { not: null } } });
  const caseGone = await prisma.clinicalCase.count({ where: { id: { in: draftIds.caseIds }, deletedAt: { not: null } } });
  expect("undo: exactly the 5 imported questions and the case", undone.questions === 5 && gone === 5 && caseGone === 1 && draftIds.undoneAt !== null);
  const left = await prisma.question.findMany({ where: { examId: f.examId, deletedAt: null }, select: { id: true, position: true } });
  expect("the rest renumbered 1…3", left.map((q) => q.position).sort().join() === "1,2,3" && left.some((q) => q.id === f.existingId), left.map((q) => q.position).join());
  expect("undo twice refused", await refused(imports.undoImport(admin, facultyId, draftImportId), "déjà été annulé"));
  expect("undo audited", (await prisma.auditLog.count({ where: { entityType: "import", entityId: draftImportId, action: "UPDATE" } })) === 1);
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  const caseIds = (await prisma.clinicalCase.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((c) => c.id);
  const importIds = (await prisma.questionImport.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((i) => i.id);
  await prisma.studySession.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.questionImport.deleteMany({ where: { id: { in: importIds } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.clinicalCase.deleteMany({ where: { id: { in: caseIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: [...questionIds, ...caseIds, ...importIds] } } });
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
    const f = await fixture(year.id, admin);
    await checkPreview(admin, f);
    const importId = await checkCommit(admin, sub, f);
    await checkPublishAndUndo(admin, f, importId, year.id);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
    const left = await prisma.module.count({ where: { name: { startsWith: PREFIX } } });
    expect("cleanup: nothing left", left === 0);
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin import checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
