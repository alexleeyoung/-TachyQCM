// Admin exams checks: npm run admin-exams:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed). Seeded content is never changed: the script builds its own
// fixture (two temporary modules in Alger 3A with a course each), then checks create /
// duplicate / edit / module lock / delete rules, "Publier les brouillons" (exactly
// the drafts, audited, `publishedAt` set once), the student catalog, the coverage
// grid, the outline order, the preview (no answers) and that another faculty's URL
// can't reach the exam. It deletes everything it created and this run's audit rows.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { EXAM_TABLE } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { prisma } from "@/lib/prisma";
import * as exams from "@/server/admin/exams";
import { loadYearExams } from "@/server/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check exams – ";
let failures = 0;
const startedAt = new Date();

/** The faculty of the admin URL (Alger), and another one that must not reach its exams. */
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

async function fixture(yearId: string) {
  const a = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}A`, sortOrder: 999 }, select: { id: true } });
  const b = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}B`, sortOrder: 1000 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: a.id, name: `${PREFIX}cours` }, select: { id: true } });
  return { moduleA: a.id, moduleB: b.id, courseId: course.id };
}

type ExamValues = Parameters<typeof exams.updateExam>[3];

async function checkCrud(adminId: string, f: Awaited<ReturnType<typeof fixture>>) {
  console.log("Create / edit / delete");
  const values: ExamValues = { moduleId: f.moduleA, kind: "EXTERNAT", examYear: 2001, period: "P2", isFreeSample: false };
  const created = await exams.createExam(adminId, facultyId, values);
  expect("exam created", created.ok);
  if (!created.ok) throw new Error("create failed");
  const id = created.id;

  const dup = await exams.createExam(adminId, facultyId, { ...values, isFreeSample: true });
  expect("duplicate refused with the existing id", !dup.ok && dup.existingId === id);
  expect(
    "live check finds it, except itself",
    (await exams.findExamByKey(facultyId, values)) === id && (await exams.findExamByKey(facultyId, values, id)) === null,
  );

  const other = await exams.createExam(adminId, facultyId, { ...values, period: "P3" });
  if (!other.ok) throw new Error("second create failed");
  const clash = await exams.updateExam(adminId, facultyId, other.id, { ...values }, { ...values, period: "P3" });
  expect("edit into an existing exam refused with its id", !clash.ok && clash.existingId === id);

  const edited = await exams.updateExam(adminId, facultyId, id, { ...values, examYear: 2002, isFreeSample: true }, values);
  expect("exam edited", edited.ok && (await prisma.exam.findUnique({ where: { id }, select: { examYear: true } }))?.examYear === 2002);
  expect("stale edit refused", await refused(exams.updateExam(adminId, facultyId, id, { ...values, examYear: 2003 }, values), "entre-temps"));

  const current: ExamValues = { ...values, examYear: 2002, isFreeSample: true };
  const moved = await exams.updateExam(adminId, facultyId, other.id, { ...values, period: "P3", moduleId: f.moduleB }, { ...values, period: "P3" });
  expect("empty exam can change module", moved.ok);
  const removed = await exams.deleteExam(adminId, facultyId, other.id);
  expect("empty exam deleted", removed.ok && (await prisma.exam.count({ where: { id: other.id } })) === 0);

  return { id, current };
}

async function checkOtherFaculty(adminId: string, id: string, current: ExamValues) {
  if (!otherFacultyId) {
    console.log("Other faculty: skipped (no Oran faculty on this branch)");
    return;
  }
  console.log("Other faculty");
  expect("its URL can't create an exam in this module", await refused(exams.createExam(adminId, otherFacultyId, { ...current, period: "P6" }), "Introuvable"));
  expect("its URL can't edit the exam", await refused(exams.updateExam(adminId, otherFacultyId, id, current, current), "Introuvable"));
  expect("its URL can't delete the exam", await refused(exams.deleteExam(adminId, otherFacultyId, id), "Introuvable"));
  expect("its URL can't publish the exam", await refused(exams.publishExamDrafts(adminId, otherFacultyId, id, 0), "Introuvable"));
  expect("its exam page and preview don't find it", (await exams.getExamOutline(otherFacultyId, id)) === null && (await exams.getExamPreview(otherFacultyId, id)) === null);
  expect("its duplicate check doesn't see it", (await exams.findExamByKey(otherFacultyId, current)) === null);
}

async function checkContent(adminId: string, f: Awaited<ReturnType<typeof fixture>>, id: string, current: ExamValues, yearId: string) {
  console.log("Content, publish, catalog");
  const kase = await prisma.clinicalCase.create({ data: { examId: id, position: 2, statement: `${PREFIX}cas` }, select: { id: true } });
  const q = (position: number, status: "PUBLISHED" | "DRAFT", clinicalCaseId: string | null = null, deletedAt: Date | null = null) =>
    prisma.question.create({
      data: {
        examId: id,
        courseId: f.courseId,
        questionType: "QCS",
        position,
        statement: `${PREFIX}question ${position}${clinicalCaseId ? " (cas)" : ""}`,
        status,
        clinicalCaseId,
        deletedAt,
        explanation: status === "PUBLISHED" ? "Parce que." : null,
        options: { create: [{ label: "A", text: "Oui", isCorrect: true }, { label: "B", text: "Non" }] },
      },
      select: { id: true },
    });
  const q1 = await q(1, "PUBLISHED");
  const qc2 = await q(2, "DRAFT", kase.id);
  const qc1 = await q(1, "DRAFT", kase.id);
  const q3 = await q(3, "DRAFT");
  await q(4, "DRAFT", null, new Date()); // soft-deleted draft: never published

  const outline = await exams.getExamOutline(facultyId, id);
  const order = outline?.items.flatMap((i) => (i.kind === "question" ? [i.question.id] : [`case`, ...i.questions.map((x) => x.id)]));
  expect("outline in exam order (case at its slot, its questions in order)", order?.join() === [q1.id, "case", qc1.id, qc2.id, q3.id].join(), order?.join());
  expect("outline warns about missing explanations", outline?.items.some((i) => i.kind === "question" && i.question.noExplanation) === true);
  expect("course coverage counts non-deleted questions", outline?.courses.find((c) => c.id === f.courseId)?.count === 4);

  const preview = await exams.getExamPreview(facultyId, id);
  expect("preview never carries answers", !JSON.stringify(preview).includes("isCorrect") && !JSON.stringify(preview).includes("Parce que"));
  expect("preview numbers questions 1…4", preview?.items.flatMap((i) => (i.kind === "question" ? [i.question.number] : i.questions.map((x) => x.number))).join() === "1,2,3,4");

  const blockedDelete = await exams.deleteExam(adminId, facultyId, id);
  expect("non-empty exam can't be deleted (soft-deleted counted)", !blockedDelete.ok && blockedDelete.questions === 5 && blockedDelete.cases === 1);
  expect("module of a non-empty exam can't change", await refused(exams.updateExam(adminId, facultyId, id, { ...current, moduleId: f.moduleB }, current), "module"));

  let catalog = await loadYearExams(yearId);
  expect("student catalog shows the exam with its published question only", catalog.find((e) => e.id === id)?.questionCount === 1);

  const publishedAt = async () => (await prisma.exam.findUniqueOrThrow({ where: { id }, select: { publishedAt: true } })).publishedAt;
  expect("a fixture exam starts without publishedAt", (await publishedAt()) === null);

  expect("publish refused when the draft count changed", await refused(exams.publishExamDrafts(adminId, facultyId, id, 2), "entre-temps"));
  const firstPublish = new Date("2026-11-01T10:00:00Z");
  const published = await exams.publishExamDrafts(adminId, facultyId, id, 3, firstPublish);
  expect("publishes exactly the 3 drafts", published.published === 3);
  expect("the first publish sets publishedAt", (await publishedAt())?.getTime() === firstPublish.getTime());
  const statuses = await prisma.question.findMany({ where: { examId: id }, select: { id: true, status: true, deletedAt: true } });
  expect("soft-deleted draft stays a draft", statuses.filter((s) => s.deletedAt).every((s) => s.status === "DRAFT"));
  const audits = await prisma.auditLog.count({ where: { actorId: adminId, action: "PUBLISH", entityType: "question", entityId: { in: [qc1.id, qc2.id, q3.id] }, createdAt: { gte: startedAt } } });
  expect("one PUBLISH audit row per question", audits === 3);

  // A later draft published again: the exam is not "new" a second time
  await q(5, "DRAFT");
  await exams.publishExamDrafts(adminId, facultyId, id, 1, new Date("2026-11-20T10:00:00Z"));
  expect("a second publish keeps publishedAt", (await publishedAt())?.getTime() === firstPublish.getTime());

  catalog = await loadYearExams(yearId);
  expect("student catalog sees the 5 published questions", catalog.find((e) => e.id === id)?.questionCount === 5);

  const list = await exams.listExamsAdmin(facultyId, tableStateFromParams({ q: PREFIX.slice(0, -3) }, EXAM_TABLE));
  const row = list.rows.find((r) => r.id === id);
  expect("admin list row counts", row?.published === 5 && row.drafts === 0 && row.deleted === 1 && row.cases === 1);
  if (otherFacultyId) {
    const foreign = await exams.listExamsAdmin(otherFacultyId, tableStateFromParams({ q: PREFIX.slice(0, -3) }, EXAM_TABLE));
    expect("another faculty's list doesn't show it", !foreign.rows.some((r) => r.id === id));
  }

  const options = await exams.getExamFormOptions(facultyId);
  const coverage = await exams.getExamCoverage(options, f.moduleA, current.kind, new Date());
  const cell = coverage?.grid.rows.find((r) => r.year === 2002)?.cells.find((c) => c.period === "P2");
  expect("coverage grid shows the exam in its cell", cell?.exam?.id === id && cell.exam.published === 5);
}

async function cleanup(adminId: string) {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  await prisma.question.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.clinicalCase.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { actorId: adminId, entityType: { in: ["exam", "question"] }, createdAt: { gte: startedAt } } });
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  // Straight from the database: `@/server/faculties` needs Next (notFound)
  const [alger, oran] = await Promise.all(
    ["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })),
  );
  if (!alger) throw new Error("No Alger faculty: run `npm run seed:demo` first");
  facultyId = alger.id;
  otherFacultyId = oran?.id ?? "";
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(admin.id); // leftovers of a crashed run
  try {
    const f = await fixture(year.id);
    const { id, current } = await checkCrud(admin.id, f);
    await checkOtherFaculty(admin.id, id, current);
    await checkContent(admin.id, f, id, current, year.id);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup(admin.id);
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin exams checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
