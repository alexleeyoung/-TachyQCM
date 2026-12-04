// Admin modules and courses checks: npm run admin-modules:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed). Seeded content is never changed: the script builds its own
// fixture (two temporary modules in 3A, an exam, questions, a session, student
// stats), checks tree counts, create / rename / reorder / paste, refused deletes,
// the merge (totals before / after) and the move rules, then deletes everything
// it created and this run's audit rows.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AdminError } from "@/lib/admin/action-result";
import { mergeStats } from "@/lib/admin/courses";
import { prisma } from "@/lib/prisma";
import * as modules from "@/server/admin/modules";
import { loadYearModules } from "@/server/structure";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check – ";
const MODULE_A = `${PREFIX}module A`;
const MODULE_B = `${PREFIX}module B`;
const SESSION_NAME = `${PREFIX}session`;
let failures = 0;
const startedAt = new Date();

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refusedWith(promise: Promise<unknown>, message?: string): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof AdminError && (!message || error.message.includes(message));
  }
}

/** The faculty of the admin URL: Alger, passed explicitly to every service. */
let facultyId = "";
/** Another faculty: its admin URL must not reach Alger's modules and courses. */
let otherFacultyId = "";

async function checkTreeCounts() {
  console.log("Tree");
  const tree = await modules.getYearTree(facultyId, "3a");
  expect("3A tree loads", tree !== null && tree.year.slug === "3a" && tree.modules.length > 0);
  if (!tree) return;
  const course = tree.courses.find((c) => c.published > 0)!;
  const published = await prisma.question.count({ where: { courseId: course.id, status: "PUBLISHED", deletedAt: null } });
  const sessions = await prisma.sessionCourse.count({ where: { courseId: course.id } });
  expect(`course counts match (${course.name})`, course.published === published && course.sessionsCount === sessions);
  const mod = tree.modules.find((m) => m.id === course.moduleId)!;
  const exams = await prisma.exam.count({ where: { moduleId: mod.id } });
  expect("module exam count matches", mod.examsCount === exams);
  expect("unknown slug falls back to the first year", (await modules.getYearTree(facultyId, "nope"))?.year.id === tree.years[0].id);
}

async function checkModulesAndCourses(adminId: string, yearId: string) {
  console.log("Modules and courses");
  const { id: moduleId } = await modules.createModule(adminId, facultyId, yearId, MODULE_A);
  expect("duplicate module name refused (accents / case)", await refusedWith(modules.createModule(adminId, facultyId, yearId, MODULE_A.toUpperCase()), "déjà"));

  await modules.renameModule(adminId, facultyId, moduleId, `${MODULE_A} bis`, MODULE_A);
  expect("stale rename refused", await refusedWith(modules.renameModule(adminId, facultyId, moduleId, "X module", MODULE_A), "entre-temps"));
  await modules.renameModule(adminId, facultyId, moduleId, MODULE_A, `${MODULE_A} bis`);

  const { ids } = await modules.createCourses(adminId, facultyId, moduleId, ["Cours un", "Cours deux", "Cours trois"]);
  expect("pasted list created in order", ids.length === 3);
  expect("pasting an existing name refused", await refusedWith(modules.createCourses(adminId, facultyId, moduleId, ["Nouveau", "cours UN"]), "existe déjà"));
  expect("refused paste created nothing", (await prisma.course.count({ where: { moduleId } })) === 3);

  const sidebar = await loadYearModules(yearId);
  const inSidebar = sidebar.find((m) => m.id === moduleId);
  expect("new courses in the student structure data", inSidebar?.courses.map((c) => c.name).join() === "Cours un,Cours deux,Cours trois");

  await modules.moveCourse(adminId, facultyId, ids[2], "up");
  const order = await prisma.course.findMany({ where: { moduleId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
  expect("course moved up one place", order.map((c) => c.id).join() === [ids[0], ids[2], ids[1]].join());

  await modules.renameCourse(adminId, facultyId, ids[0], "Cours premier", "Cours un");
  expect("course renamed", (await prisma.course.findUnique({ where: { id: ids[0] }, select: { name: true } }))?.name === "Cours premier");
  expect("rename to a sibling's name refused", await refusedWith(modules.renameCourse(adminId, facultyId, ids[0], "cours deux", "Cours premier"), "déjà"));

  if (otherFacultyId) {
    expect("another faculty can't rename this module", await refusedWith(modules.renameModule(adminId, otherFacultyId, moduleId, "X", MODULE_A), "Introuvable"));
    expect("another faculty can't add courses here", await refusedWith(modules.createCourses(adminId, otherFacultyId, moduleId, ["Intrus"]), "Introuvable"));
    expect("another faculty can't delete this course", await refusedWith(modules.deleteCourse(adminId, otherFacultyId, ids[0]), "Introuvable"));
    expect("another faculty can't create a module in this year", await refusedWith(modules.createModule(adminId, otherFacultyId, yearId, "Intrus"), "Introuvable"));
  }

  const blocked = await modules.deleteModule(adminId, facultyId, moduleId);
  expect("module with courses can't be deleted", !blocked.ok && blocked.coursesCount === 3 && blocked.examsCount === 0);

  const { id: otherId } = await modules.createModule(adminId, facultyId, yearId, MODULE_B);
  await modules.moveCourseToModule(adminId, facultyId, ids[1], otherId);
  expect("empty course moved to another module", (await prisma.course.findUnique({ where: { id: ids[1] }, select: { moduleId: true } }))?.moduleId === otherId);

  const removed = await modules.deleteCourse(adminId, facultyId, ids[1]);
  expect("unused course deleted", removed.ok && (await prisma.course.count({ where: { id: ids[1] } })) === 0);
  const emptied = await modules.deleteModule(adminId, facultyId, otherId);
  expect("empty module deleted", emptied.ok && (await prisma.module.count({ where: { id: otherId } })) === 0);

  return { moduleId, keep: ids[0], merged: ids[2] };
}

/** Questions, a session and stats on two courses of the temporary module, then merge `merged` into `keep`. */
async function checkMerge(adminId: string, yearId: string, moduleId: string, keep: string, merged: string) {
  console.log("Merge");
  const exam = await prisma.exam.create({ data: { moduleId, kind: "EXTERNAT", examYear: 1999, period: "P1" }, select: { id: true } });
  const question = (courseId: string, position: number, status: "PUBLISHED" | "DRAFT" = "PUBLISHED") => ({
    examId: exam.id,
    courseId,
    questionType: "QCS" as const,
    position,
    statement: `${PREFIX}question ${position}`,
    status,
  });
  await prisma.question.createMany({ data: [question(keep, 1), question(merged, 2), question(merged, 3), question(merged, 4, "DRAFT")] });

  const students = await prisma.user.findMany({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, take: 2, select: { id: true } });
  const [s1, s2] = students;
  const session = await prisma.studySession.create({
    data: { userId: s1.id, facultyYearId: yearId, name: SESSION_NAME, mode: "BY_QCM", questionsCount: 0 },
    select: { id: true },
  });
  // Session filter on both courses: one row after the merge
  await prisma.sessionCourse.createMany({ data: [{ sessionId: session.id, courseId: keep }, { sessionId: session.id, courseId: merged }] });
  const older = new Date("2026-01-10T10:00:00Z");
  const newer = new Date("2026-02-20T10:00:00Z");
  await prisma.userCourseStat.createMany({
    data: [
      { userId: s1.id, courseId: keep, answeredCount: 10, correctCount: 6, lastAnsweredAt: older },
      { userId: s1.id, courseId: merged, answeredCount: 4, correctCount: 1, lastAnsweredAt: newer },
      { userId: s2.id, courseId: merged, answeredCount: 3, correctCount: 3, lastAnsweredAt: older },
    ],
  });

  const tree = await modules.getYearTree(facultyId, "3a");
  const shown = tree?.courses.find((c) => c.id === merged);
  expect("tree counts of the merged course", shown?.published === 2 && shown.drafts === 1 && shown.questionsTotal === 3 && shown.sessionsCount === 1 && shown.statsCount === 2 && shown.examsCount === 1);

  const blocked = await modules.deleteCourse(adminId, facultyId, merged);
  expect("used course can't be deleted (right counts)", !blocked.ok && blocked.questions === 3 && blocked.sessions === 1 && blocked.stats === 2);
  const { id: otherId } = await modules.createModule(adminId, facultyId, yearId, MODULE_B);
  expect("course with questions can't change module", await refusedWith(modules.moveCourseToModule(adminId, facultyId, merged, otherId), "a des questions"));

  const totals = async () => ({
    questions: await prisma.question.count({ where: { examId: exam.id } }),
    answered: (await prisma.userCourseStat.aggregate({ where: { courseId: { in: [keep, merged] } }, _sum: { answeredCount: true } }))._sum.answeredCount ?? 0,
    correct: (await prisma.userCourseStat.aggregate({ where: { courseId: { in: [keep, merged] } }, _sum: { correctCount: true } }))._sum.correctCount ?? 0,
  });
  const before = await totals();
  const moved = await modules.mergeCourses(adminId, facultyId, merged, keep);
  const after = await totals();

  expect("merge reports what moved", moved.questions === 3 && moved.sessions === 1 && moved.stats === 2);
  expect("every question kept, all on the remaining course", after.questions === before.questions && (await prisma.question.count({ where: { courseId: keep } })) === 4);
  expect("answer totals kept", after.answered === before.answered && after.correct === before.correct);
  expect("merged course deleted", (await prisma.course.count({ where: { id: merged } })) === 0);
  const filters = await prisma.sessionCourse.findMany({ where: { sessionId: session.id }, select: { courseId: true } });
  expect("session filter kept once", filters.length === 1 && filters[0].courseId === keep);

  const stat1 = await prisma.userCourseStat.findUniqueOrThrow({ where: { userId_courseId: { userId: s1.id, courseId: keep } } });
  const expected = mergeStats({ answeredCount: 10, correctCount: 6, lastAnsweredAt: older }, { answeredCount: 4, correctCount: 1, lastAnsweredAt: newer });
  expect(
    "overlapping stats added, latest date kept (mergeStats)",
    stat1.answeredCount === expected.answeredCount && stat1.correctCount === expected.correctCount && stat1.lastAnsweredAt.getTime() === expected.lastAnsweredAt.getTime(),
  );
  const stat2 = await prisma.userCourseStat.findUnique({ where: { userId_courseId: { userId: s2.id, courseId: keep } } });
  expect("other student's stats moved", stat2?.answeredCount === 3 && stat2.correctCount === 3);

  const audit = await prisma.auditLog.findFirst({ where: { actorId: adminId, entityType: "course", entityId: merged, createdAt: { gte: startedAt }, after: { path: ["mergedInto"], equals: keep } } });
  expect("one audit row with mergedInto and moved counts", audit !== null && JSON.stringify(audit.after).includes('"questions":3'));

  expect("merging a course into itself refused", await refusedWith(modules.mergeCourses(adminId, facultyId, keep, keep), "autre"));
  const { ids: [elsewhere] } = await modules.createCourses(adminId, facultyId, otherId, ["Cours ailleurs"]);
  expect("merging across modules refused", await refusedWith(modules.mergeCourses(adminId, facultyId, elsewhere, keep), "même module"));
}

async function cleanup(adminId: string) {
  // One statement at a time: a long batch transaction times out on a slow network
  const temp = await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } });
  const moduleIds = temp.map((m) => m.id);
  const courseIds = (await prisma.course.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((c) => c.id);
  await prisma.studySession.deleteMany({ where: { name: SESSION_NAME } });
  await prisma.userCourseStat.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.sessionCourse.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.question.deleteMany({ where: { exam: { moduleId: { in: moduleIds } } } });
  await prisma.exam.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { actorId: adminId, entityType: { in: ["module", "course"] }, createdAt: { gte: startedAt } } });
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
    await checkTreeCounts();
    const { moduleId, keep, merged } = await checkModulesAndCourses(admin.id, year.id);
    await checkMerge(admin.id, year.id, moduleId, keep, merged);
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
    console.log(failures === 0 ? "\nAll admin modules checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
