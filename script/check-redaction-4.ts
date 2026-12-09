// Sub admin workspace part 4 checks: npm run redaction-4:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script creates two temporary Oran sub
// admins, a temporary module + exam in Oran and one in Alger, then imports the template as
// a sub admin: publish refused, drafts owned by them (questions and cases), invisible to
// students, "Envoyer en relecture" puts them in the admin queue, an admin publishes one from
// there; undo of someone else's import refused, own undo works; Alger refused; history
// limited to the author. It deletes what it created. Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { examToTable, TEMPLATE_EXAMPLE, type ExportItem } from "@/lib/admin/import/export";
import type { RawRow } from "@/lib/admin/import/parse";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import * as bank from "@/server/admin/question-bank";
import * as imports from "@/server/admin/import";
import { tableToXlsx } from "@/server/admin/import-file";
import type { Actor } from "@/server/admin/questions";
import { assertStaffFaculty } from "@/server/staff-faculties";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check redaction 4 – ";
const EMAIL_PREFIX = "check-redaction-4-";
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

/** The template with prefixed course names (they never match seeded ones). */
const ITEMS: ExportItem[] = TEMPLATE_EXAMPLE.map((item) =>
  item.kind === "question"
    ? { kind: "question", question: { ...item.question, courseName: `${PREFIX}${item.question.courseName}` } }
    : { ...item, questions: item.questions.map((q) => ({ ...q, courseName: `${PREFIX}${q.courseName}` })) },
);
const COURSES = [...new Set(ITEMS.flatMap((i) => (i.kind === "question" ? [i.question.courseName] : i.questions.map((q) => q.courseName))))];
const TABLE = examToTable(ITEMS);
const ROWS: RawRow[] = TABLE.slice(1).map((cells, i) => ({
  line: i + 2,
  cells: Object.fromEntries(TABLE[0].map((h, k) => [h, cells[k]])) as RawRow["cells"],
}));

async function createSubAdmin(tag: string, facultyId: string): Promise<Actor> {
  return prisma.user.create({
    data: { email: `${EMAIL_PREFIX}${tag}${EMAIL_DOMAIN}`, name: `Check ${tag}`, role: "SUB_ADMIN", staffFaculties: { create: [{ facultyId }] } },
    select: { id: true, role: true },
  });
}

/** A temporary module with every template course and an empty exam. */
async function fixtureExam(facultyId: string): Promise<string> {
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId }, orderBy: { studyYear: { sortOrder: "asc" } }, select: { id: true } });
  const m = await prisma.module.create({ data: { facultyYearId: year.id, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  await prisma.course.createMany({ data: COURSES.map((name, i) => ({ moduleId: m.id, name, sortOrder: i })) });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2003, period: "P2" }, select: { id: true } });
  return exam.id;
}

const commit = (actor: Actor, facultyId: string, examId: string, patch: Partial<imports.CommitInput> = {}) =>
  imports.commitImport(actor, facultyId, { examId, fileName: "modele.xlsx", rows: ROWS, skipped: 0, publish: false, ...patch });

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: EMAIL_DOMAIN } }, select: { id: true, role: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger || !oran) throw new Error("Alger and Oran are needed: run `npm run seed:demo` first");

  await cleanup(); // leftovers of a crashed run
  try {
    const a = await createSubAdmin("a", oran.id);
    const b = await createSubAdmin("b", oran.id);
    const oranExam = await fixtureExam(oran.id);
    const algerExam = await fixtureExam(alger.id);

    console.log("Permission");
    expect("sub admins: importOwn yes, import (publish, new exam, new course) no", can("SUB_ADMIN", "question.importOwn") && !can("SUB_ADMIN", "question.import"));
    expect("students can't import", !can("USER", "question.importOwn"));

    console.log("Preview and drafts only");
    const preview = await imports.previewImport(oran.id, oranExam, "modele.xlsx", await tableToXlsx(TABLE, { readme: true }));
    expect("preview of a real .xlsx: every row valid", preview.ok && preview.preview.summary.errors === 0 && preview.preview.summary.valid === ROWS.length);
    expect("publish flag refused", await refused(commit(a, oran.id, oranExam, { publish: true }), imports.DRAFTS_ONLY));
    expect("…nothing saved", (await prisma.question.count({ where: { examId: oranExam } })) === 0);

    const draft = await commit(a, oran.id, oranExam);
    const draftImp = await prisma.questionImport.findUniqueOrThrow({ where: { id: draft.importId }, select: { questionIds: true, caseIds: true, createdById: true } });
    const draftQs = await prisma.question.findMany({ where: { id: { in: draftImp.questionIds } }, select: { status: true, createdById: true, readyForReviewAt: true } });
    const draftCases = await prisma.clinicalCase.findMany({ where: { id: { in: draftImp.caseIds } }, select: { createdById: true } });
    expect("import as drafts: every question a draft by A", !draft.published && !draft.sentToReview && draftQs.length === ROWS.length && draftQs.every((q) => q.status === "DRAFT" && q.createdById === a.id));
    expect("cases owned by A", draftCases.length > 0 && draftCases.every((c) => c.createdById === a.id));
    expect("import row by A", draftImp.createdById === a.id);
    expect("kept drafts are not in the admin queue", draftQs.every((q) => q.readyForReviewAt === null));
    expect("students see nothing: no published question in the exam", (await prisma.question.count({ where: { examId: oranExam, status: "PUBLISHED" } })) === 0);

    const sent = await commit(a, oran.id, oranExam, { sendToReview: true, fileName: "relecture.xlsx" });
    const sentIds = (await prisma.questionImport.findUniqueOrThrow({ where: { id: sent.importId }, select: { questionIds: true } })).questionIds;
    const inQueue = await prisma.question.count({ where: { id: { in: sentIds }, ...bank.awaitingReviewWhere(oran.id) } });
    expect("'Envoyer en relecture': drafts in the admin queue", sent.sentToReview && inQueue === sentIds.length, `${inQueue}/${sentIds.length}`);
    const readyAudits = await prisma.auditLog.count({ where: { entityType: "import", entityId: sent.importId, after: { path: ["readyForReview"], equals: true } } });
    expect("import audit row says sent to review", readyAudits === 1);

    console.log("Admin publishes from the review queue");
    const target = await prisma.question.findUniqueOrThrow({ where: { id: sentIds[0] }, select: { updatedAt: true } });
    await bank.publishReviewed(admin, oran.id, sentIds[0], target.updatedAt);
    const published = await prisma.question.findUniqueOrThrow({ where: { id: sentIds[0] }, select: { status: true, createdById: true } });
    expect("published by the admin, still authored by A", published.status === "PUBLISHED" && published.createdById === a.id);
    expect("exam publishedAt set at the first publication", (await prisma.exam.findUniqueOrThrow({ where: { id: oranExam }, select: { publishedAt: true } })).publishedAt !== null);

    console.log("Undo and history");
    const adminImport = await commit(admin, oran.id, oranExam, { fileName: "admin.xlsx" });
    expect("A can't undo an admin's import", await refused(imports.undoImport(a, oran.id, adminImport.importId), imports.NOT_YOUR_IMPORT));
    expect("B can't undo A's import", await refused(imports.undoImport(b, oran.id, draft.importId), imports.NOT_YOUR_IMPORT));
    const aHistory = await imports.listImports(oran.id, new Date(), { authorId: a.id });
    expect("A's history: their 2 imports only", aHistory.length === 2 && aHistory.every((h) => h.id === draft.importId || h.id === sent.importId));
    expect("B's history: empty", (await imports.listImports(oran.id, new Date(), { authorId: b.id })).length === 0);
    const all = new Set([draft.importId, sent.importId, adminImport.importId]);
    expect("the faculty's full history (admin) lists all three", (await imports.listImports(oran.id)).filter((h) => all.has(h.id)).length === 3);
    const undone = await imports.undoImport(a, oran.id, draft.importId);
    expect("own undo works", undone.questions === ROWS.length && (await prisma.question.count({ where: { id: { in: draftImp.questionIds }, deletedAt: null } })) === 0);
    expect("admin's import untouched", (await prisma.question.count({ where: { id: { in: (await prisma.questionImport.findUniqueOrThrow({ where: { id: adminImport.importId } })).questionIds }, deletedAt: null } })) === ROWS.length);

    console.log("Other faculty");
    expect("Alger refused for an Oran sub admin (action guard)", await refused(assertStaffFaculty(a, alger.id), "accès"));
    expect("Alger exam refused inside Oran", await refused(commit(a, oran.id, algerExam), "Introuvable"));
    expect("Alger exam unchanged", (await prisma.question.count({ where: { examId: algerExam } })) === 0);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
    expect("cleanup: nothing left", (await prisma.module.count({ where: { name: { startsWith: PREFIX } } })) === 0);
  }
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  const caseIds = (await prisma.clinicalCase.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((c) => c.id);
  const importIds = (await prisma.questionImport.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((i) => i.id);
  await prisma.questionImport.deleteMany({ where: { id: { in: importIds } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.clinicalCase.deleteMany({ where: { id: { in: caseIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: [...questionIds, ...caseIds, ...importIds] } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: EMAIL_PREFIX, endsWith: EMAIL_DOMAIN } } });
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll redaction part 4 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
