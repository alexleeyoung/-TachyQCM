// Admin exams checks: npm run admin-exams:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed). Seeded content is never changed: the script builds its own
// fixture (two temporary modules in 3A with a course each), then checks create /
// duplicate / edit / module lock / delete rules, "Publier les brouillons" (exactly
// the drafts, audited), the student catalog, the coverage grid, the outline order
// and the preview (no answers). It deletes everything it created and this run's
// audit rows. Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { EXAM_TABLE } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import { prisma } from "@/lib/prisma";
import * as exams from "@/server/admin/exams";
import { loadDefaultFaculty } from "@/server/faculties";
import { loadYearExams } from "@/server/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check exams – ";
let failures = 0;
const startedAt = new Date();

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

async function checkCrud(adminId: string, f: Awaited<ReturnType<typeof fixture>>) {
  console.log("Create / edit / delete");
  const values = { moduleId: f.moduleA, kind: "EXTERNAT" as const, examYear: 2001, period: "P2" as const, isFreeSample: false };
  const created = await exams.createExam(adminId, values);
  expect("exam created", created.ok);
  if (!created.ok) throw new Error("create failed");
  const id = created.id;

  const dup = await exams.createExam(adminId, { ...values, isFreeSample: true });
  expect("duplicate refused with the existing id", !dup.ok && dup.existingId === id);
  expect("live check finds it, except itself", (await exams.findExamByKey(values)) === id && (await exams.findExamByKey(values, id)) === null);

  const other = await exams.createExam(adminId, { ...values, period: "P3" });
  if (!other.ok) throw new Error("second create failed");
  const clash = await exams.updateExam(adminId, other.id, { ...values }, { ...values, period: "P3" });
  expect("edit into an existing exam refused with its id", !clash.ok && clash.existingId === id);

  const edited = await exams.updateExam(adminId, id, { ...values, examYear: 2002, isFreeSample: true }, values);
  expect("exam edited", edited.ok && (await prisma.exam.findUnique({ where: { id }, select: { examYear: true } }))?.examYear === 2002);
  expect("stale edit refused", await refused(exams.updateExam(adminId, id, { ...values, examYear: 2003 }, values), "entre-temps"));

  const current = { ...values, examYear: 2002, isFreeSample: true };
  const moved = await exams.updateExam(adminId, other.id, { ...values, period: "P3", moduleId: f.moduleB }, { ...values, period: "P3" });
  expect("empty exam can change module", moved.ok);
  const removed = await exams.deleteExam(adminId, other.id);
  expect("empty exam deleted", removed.ok && (await prisma.exam.count({ where: { id: other.id } })) === 0);

  return { id, current };
}

async function checkContent(adminId: string, f: Awaited<ReturnType<typeof fixture>>, id: string, current: Parameters<typeof exams.updateExam>[2], yearId: string, facultyId: string) {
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

  const outline = await exams.getExamOutline(id);
  const order = outline?.items.flatMap((i) => (i.kind === "question" ? [i.question.id] : [`case`, ...i.questions.map((x) => x.id)]));
  expect("outline in exam order (case at its slot, its questions in order)", order?.join() === [q1.id, "case", qc1.id, qc2.id, q3.id].join(), order?.join());
  expect("outline warns about missing explanations", outline?.items.some((i) => i.kind === "question" && i.question.noExplanation) === true);
  expect("course coverage counts non-deleted questions", outline?.courses.find((c) => c.id === f.courseId)?.count === 4);

  const preview = await exams.getExamPreview(id);
  expect("preview never carries answers", !JSON.stringify(preview).includes("isCorrect") && !JSON.stringify(preview).includes("Parce que"));
  expect("preview numbers questions 1…4", preview?.items.flatMap((i) => (i.kind === "question" ? [i.question.number] : i.questions.map((x) => x.number))).join() === "1,2,3,4");

  const blockedDelete = await exams.deleteExam(adminId, id);
  expect("non-empty exam can't be deleted (soft-deleted counted)", !blockedDelete.ok && blockedDelete.questions === 5 && blockedDelete.cases === 1);
  expect("module of a non-empty exam can't change", await refused(exams.updateExam(adminId, id, { ...current, moduleId: f.moduleB }, current), "module"));

  let catalog = await loadYearExams(yearId);
  expect("student catalog shows the exam with its published question only", catalog.find((e) => e.id === id)?.questionCount === 1);

  expect("publish refused when the draft count changed", await refused(exams.publishExamDrafts(adminId, id, 2), "entre-temps"));
  const published = await exams.publishExamDrafts(adminId, id, 3);
  expect("publishes exactly the 3 drafts", published.published === 3);
  const statuses = await prisma.question.findMany({ where: { examId: id }, select: { id: true, status: true, deletedAt: true } });
  expect("soft-deleted draft stays a draft", statuses.filter((s) => s.deletedAt).every((s) => s.status === "DRAFT"));
  const audits = await prisma.auditLog.count({ where: { actorId: adminId, action: "PUBLISH", entityType: "question", entityId: { in: [qc1.id, qc2.id, q3.id] }, createdAt: { gte: startedAt } } });
  expect("one PUBLISH audit row per question", audits === 3);

  catalog = await loadYearExams(yearId);
  expect("student catalog sees the 4 published questions", catalog.find((e) => e.id === id)?.questionCount === 4);

  const list = await exams.listExamsAdmin(facultyId, tableStateFromParams({ q: PREFIX.slice(0, -3) }, EXAM_TABLE));
  const row = list.rows.find((r) => r.id === id);
  expect("admin list row counts", row?.published === 4 && row.drafts === 0 && row.deleted === 1 && row.cases === 1);

  const options = await exams.getExamFormOptions(facultyId);
  const coverage = await exams.getExamCoverage(options, f.moduleA, current.kind, new Date());
  const cell = coverage?.grid.rows.find((r) => r.year === 2002)?.cells.find((c) => c.period === "P2");
  expect("coverage grid shows the exam in its cell", cell?.exam?.id === id && cell.exam.published === 4);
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
  const faculty = await loadDefaultFaculty();
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: faculty.id, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(admin.id); // leftovers of a crashed run
  try {
    const f = await fixture(year.id);
    const { id, current } = await checkCrud(admin.id, f);
    await checkContent(admin.id, f, id, current, year.id, faculty.id);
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
