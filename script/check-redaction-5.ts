// Sub admin workspace part 5 checks: npm run redaction-5:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script creates two temporary Oran sub
// admins and one Alger sub admin, a temporary Oran module with three exams and an Alger
// module with one, then checks assignments (team and faculty refusals, one owner at a time,
// "Terminé" by the owner only, cleared when someone leaves the team), requests (existing
// exam / course refused, duplicate refused, done / rejected once, course created from a
// request, admin badge), the team page numbers against direct counts, and the audit rows'
// faculty. It deletes what it created. Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { acceptedRate, lastWeeks, monthStartDay } from "@/lib/admin/team";
import { prisma } from "@/lib/prisma";
import { algiersDay } from "@/lib/streak";
import { listAssignedExams } from "@/server/admin/exams";
import { unassignStaff } from "@/server/admin/faculties";
import type { Actor } from "@/server/admin/questions";
import * as team from "@/server/admin/team";
import { getAdminHomeData, getStaffCounts } from "@/server/staff";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check redaction 5 – ";
const EMAIL_PREFIX = "check-redaction-5-";
const EMAIL_DOMAIN = "@tachyqcm.test";
const DAY = 24 * 60 * 60 * 1000;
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

async function createSubAdmin(tag: string, facultyId: string): Promise<Actor> {
  return prisma.user.create({
    data: { email: `${EMAIL_PREFIX}${tag}${EMAIL_DOMAIN}`, name: `Check ${tag}`, role: "SUB_ADMIN", staffFaculties: { create: [{ facultyId }] } },
    select: { id: true, role: true },
  });
}

/** A temporary module with one course and `periods.length` empty exams of 2004. */
async function fixtureModule(facultyId: string, periods: ("P1" | "P2" | "P3")[]) {
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId }, orderBy: { studyYear: { sortOrder: "asc" } }, select: { id: true } });
  const m = await prisma.module.create({ data: { facultyYearId: year.id, name: `${PREFIX}${facultyId}`, sortOrder: 999 }, select: { id: true } });
  const course = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}cours` }, select: { id: true } });
  const exams = [];
  for (const period of periods) {
    exams.push((await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2004, period }, select: { id: true } })).id);
  }
  return { moduleId: m.id, courseId: course.id, exams };
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: EMAIL_DOMAIN } }, select: { id: true, role: true } });
  const student = await prisma.user.findFirst({ where: { role: "USER", email: { endsWith: EMAIL_DOMAIN } }, select: { id: true } });
  if (!admin || !student) throw new Error("No seeded admin / student: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true, slug: true } })));
  if (!alger || !oran) throw new Error("Alger and Oran are needed: run `npm run seed:demo` first");

  await cleanup(); // leftovers of a crashed run
  try {
    const a = await createSubAdmin("a", oran.id);
    const b = await createSubAdmin("b", oran.id);
    const algerSub = await createSubAdmin("alger", alger.id);
    const o = await fixtureModule(oran.id, ["P1", "P2", "P3"]);
    const g = await fixtureModule(alger.id, ["P1"]);
    const [e1, e2, e3] = o.exams;

    console.log("Assignments (T1)");
    expect("an Alger sub admin can't be given an Oran exam", await refused(team.assignExams(admin.id, oran.id, algerSub.id, [e1]), team.NOT_IN_TEAM));
    expect("an Alger exam can't be assigned from Oran", await refused(team.assignExams(admin.id, oran.id, a.id, [e1, g.exams[0]]), "Introuvable"));
    expect("…nothing written", (await prisma.examAssignment.count({ where: { examId: { in: [...o.exams, ...g.exams] } } })) === 0);
    const first = await team.assignExams(admin.id, oran.id, a.id, [e1, e2]);
    expect("two exams given to A", first.assigned === 2);
    expect("giving them again changes nothing", (await team.assignExams(admin.id, oran.id, a.id, [e1, e2])).assigned === 0);
    const moved = await team.assignExams(admin.id, oran.id, b.id, [e2, e3]);
    const e2Holder = await prisma.examAssignment.findUniqueOrThrow({ where: { examId: e2 }, select: { userId: true } });
    expect("one owner at a time: E2 moves to B", moved.assigned === 2 && e2Holder.userId === b.id);
    const aList = await listAssignedExams(oran.id, a.id);
    expect("A's 'Mes examens à saisir': E1 only", aList.length === 1 && aList[0].id === e1 && aList[0].assignee?.id === a.id);
    expect("B can't mark A's exam done", await refused(team.setAssignmentDone(b, oran.id, e1, true), team.NOT_YOUR_ASSIGNMENT));
    expect("A can't mark an unassigned Alger exam (other faculty)", await refused(team.setAssignmentDone(a, oran.id, g.exams[0], true), "Introuvable"));
    await team.setAssignmentDone(a, oran.id, e1, true);
    await team.setAssignmentDone(a, oran.id, e1, true); // second click: no-op
    const doneAudits = await prisma.auditLog.count({ where: { entityType: "exam", entityId: e1, after: { path: ["assignmentDone"], equals: true } } });
    expect("A marks E1 done, once", doneAudits === 1 && (await prisma.examAssignment.findUniqueOrThrow({ where: { examId: e1 } })).doneAt !== null);
    expect("done exams come after open ones", (await team.assignExams(admin.id, oran.id, a.id, [e3])).assigned === 1 && (await listAssignedExams(oran.id, a.id)).map((r) => r.id).join() === [e3, e1].join());
    await team.unassignExam(admin.id, oran.id, e3);
    expect("unassign: E3 free again", (await prisma.examAssignment.count({ where: { examId: e3 } })) === 0);
    expect("unassign twice refused", await refused(team.unassignExam(admin.id, oran.id, e3), "plus attribué"));
    const examAudits = await prisma.auditLog.findMany({ where: { entityType: "exam", entityId: { in: o.exams } }, select: { facultyId: true } });
    expect("every assignment audit row carries Oran", examAudits.length >= 6 && examAudits.every((r) => r.facultyId === oran.id), `${examAudits.length} rows`);

    console.log("Requests (T3)");
    const examReq = { kind: "EXAM" as const, moduleId: o.moduleId, examKind: "EXTERNAT" as const, examYear: 2005, period: "P1" as const, note: "Sujet en photo" };
    expect("an existing exam can't be requested", await refused(team.createContentRequest(a, oran.id, { ...examReq, examYear: 2004 }), team.EXAM_EXISTS));
    expect("an existing course can't be requested (accents / case ignored)", await refused(team.createContentRequest(a, oran.id, { kind: "COURSE", moduleId: o.moduleId, courseName: `${PREFIX}COURS`, note: null }), team.COURSE_EXISTS));
    expect("an Alger module can't be used from Oran", await refused(team.createContentRequest(algerSub, oran.id, { ...examReq, moduleId: g.moduleId }), "Introuvable"));
    const r1 = await team.createContentRequest(a, oran.id, examReq);
    expect("the same exam twice: refused, names who asked", await refused(team.createContentRequest(b, oran.id, examReq), "Déjà demandé par Check"));
    const r2 = await team.createContentRequest(b, oran.id, { kind: "COURSE", moduleId: o.moduleId, courseName: `${PREFIX}Myocardite`, note: null });
    const r3 = await team.createContentRequest(b, oran.id, { ...examReq, period: "P2", note: null });
    const counts = await getStaffCounts(admin.id, "ADMIN");
    const home = await getAdminHomeData(oran.id);
    const open = await team.countOpenRequests(oran.id);
    expect("admin badge and faculty home count the open requests", counts.requestsByFaculty[oran.slug] === open && home.requests === open && open >= 3, `${counts.requestsByFaculty[oran.slug]} / ${home.requests} / ${open}`);
    expect("sub admins get no request badge", (await getStaffCounts(a.id, "SUB_ADMIN")).requests === 0);

    // The admin creates the exam (like the pre-filled form), then marks the request done with it
    const created = await prisma.exam.create({ data: { moduleId: o.moduleId, kind: "EXTERNAT", examYear: 2005, period: "P1" }, select: { id: true } });
    await team.completeRequest(admin.id, oran.id, r1.id, created.id);
    expect("done twice refused", await refused(team.completeRequest(admin.id, oran.id, r1.id, null), team.REQUEST_HANDLED));
    expect("reject after done refused", await refused(team.rejectRequest(admin.id, oran.id, r1.id, null), team.REQUEST_HANDLED));
    expect("an Alger exam can't close an Oran request", await refused(team.completeRequest(admin.id, oran.id, r3.id, g.exams[0]), "Introuvable"));
    const { courseId } = await team.createRequestedCourse(admin.id, oran.id, r2.id, `${PREFIX}Myocardite aiguë`);
    const r2Row = await prisma.contentRequest.findUniqueOrThrow({ where: { id: r2.id }, select: { status: true, resultId: true } });
    expect("'Créer le cours' creates it and closes the request", r2Row.status === "DONE" && r2Row.resultId === courseId && (await prisma.course.count({ where: { id: courseId, moduleId: o.moduleId } })) === 1);
    await team.rejectRequest(admin.id, oran.id, r3.id, "Pas encore disponible");
    const aMine = await team.listMyRequests(a.id, oran.id);
    const bMine = await team.listMyRequests(b.id, oran.id);
    expect("A sees their handled request with the new exam", aMine.open.length === 0 && aMine.handled.length === 1 && aMine.handled[0].resultId === created.id);
    expect("B sees the refusal note", bMine.handled.some((r) => r.id === r3.id && r.status === "REJECTED" && r.responseNote === "Pas encore disponible"));
    expect("the handled exam request can be asked again once refused", (await team.createContentRequest(a, oran.id, { ...examReq, period: "P2", note: null })).id !== r3.id);
    const reqAudits = await prisma.auditLog.findMany({ where: { entityType: "content_request", entityId: { in: [r1.id, r2.id, r3.id] } }, select: { facultyId: true, action: true } });
    expect("request audit rows: 3 created + 3 handled, all in Oran", reqAudits.length === 6 && reqAudits.every((r) => r.facultyId === oran.id), `${reqAudits.length} rows`);

    console.log("Team page (T4)");
    const now = new Date();
    const q = (createdById: string, examId: string, data: { status?: "DRAFT" | "PUBLISHED"; reviewNote?: string; createdAt?: Date } = {}) =>
      prisma.question.create({
        data: { examId, courseId: examId === g.exams[0] ? g.courseId : o.courseId, createdById, questionType: "QROC", position: 0, statement: `${PREFIX}q`, answerText: "x", ...data },
        select: { id: true },
      });
    const accepted = await q(a.id, e1, { status: "PUBLISHED" });
    const late = await q(a.id, e1, { status: "PUBLISHED" });
    const sentBack = await q(a.id, e1, { reviewNote: "Revoir B" });
    await q(a.id, e1);
    await q(a.id, e1, { createdAt: new Date(now.getTime() - 21 * DAY) }); // 3 weeks ago
    await q(a.id, g.exams[0], { status: "PUBLISHED" }); // Alger: never counted in Oran
    await prisma.auditLog.createMany({
      data: [
        { actorId: admin.id, action: "PUBLISH", entityType: "question", entityId: accepted.id, facultyId: oran.id },
        { actorId: admin.id, action: "UPDATE", entityType: "question", entityId: late.id, facultyId: oran.id, after: { reviewNote: "Corrige C" } },
        { actorId: admin.id, action: "PUBLISH", entityType: "question", entityId: late.id, facultyId: oran.id },
        { actorId: admin.id, action: "UPDATE", entityType: "question", entityId: sentBack.id, facultyId: oran.id, after: { reviewNote: "Revoir B" } },
      ],
    });
    await prisma.questionReport.create({ data: { userId: student.id, questionId: accepted.id, reason: "TYPO" } });

    const page = await team.getTeamPage(oran.id, now);
    const rowA = page.members.find((m) => m.id === a.id);
    const rowB = page.members.find((m) => m.id === b.id);
    expect("one row per Oran sub admin, the Alger one absent", !!rowA && !!rowB && !page.members.some((m) => m.id === algerSub.id));
    expect("8 weeks, the last one this week", page.weeks.length === 8 && page.weeks.join() === lastWeeks(now).join());
    if (rowA) {
      const direct = await prisma.question.groupBy({
        by: ["status"],
        where: { createdById: a.id, deletedAt: null, exam: { module: { facultyYear: { facultyId: oran.id } } } },
        _count: true,
      });
      const byStatus = Object.fromEntries(direct.map((d) => [d.status, d._count]));
      expect("drafts / sent back / published vs direct counts", rowA.drafts + rowA.sentBack === byStatus.DRAFT && rowA.published === byStatus.PUBLISHED && rowA.drafts === 2 && rowA.sentBack === 1, JSON.stringify(rowA));
      const oldInMonth = algiersDay(new Date(now.getTime() - 21 * DAY)) >= monthStartDay(now) ? 1 : 0;
      expect("this week 4, this month 4 (+ the old one if still this month; Alger left out)", rowA.thisWeek === 4 && rowA.thisMonth === 4 + oldInMonth, `${rowA.thisWeek} / ${rowA.thisMonth}`);
      expect("weekly bars: 4 this week, 1 three weeks ago", rowA.weekly[7] === 4 && rowA.weekly[4] === 1 && rowA.weekly.reduce((s, n) => s + n, 0) === 5, rowA.weekly.join());
      expect("reviewed 3, accepted 1 → 33 %", rowA.reviewed === 3 && rowA.accepted === 1 && acceptedRate(rowA.accepted, rowA.reviewed) === 33);
      expect("open reports 1, open assignments 0 (E2 moved, E3 given back, E1 done)", rowA.openReports === 1 && rowA.assignedOpen === 0, `${rowA.openReports} / ${rowA.assignedOpen}`);
      expect("last activity from A's own audit rows", rowA.lastActivity !== null);
    }
    if (rowB) expect("B: nothing typed, E2 open", rowB.published === 0 && rowB.thisWeek === 0 && rowB.assignedOpen === 1 && rowB.reviewed === 0);

    console.log("Leaving the team");
    await team.assignExams(admin.id, oran.id, a.id, [e3]);
    await unassignStaff(admin.id, oran.id, a.id);
    const left = await prisma.examAssignment.findMany({ where: { userId: a.id }, select: { examId: true, doneAt: true } });
    expect("open assignments cleared, the done one kept as history", left.length === 1 && left[0].examId === e1 && left[0].doneAt !== null);
    expect("A can no longer be given an exam here", await refused(team.assignExams(admin.id, oran.id, a.id, [e3]), team.NOT_IN_TEAM));
    expect("A's questions stay theirs", (await prisma.question.count({ where: { createdById: a.id, examId: e1 } })) === 5);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
    expect("cleanup: nothing left", (await prisma.module.count({ where: { name: { startsWith: PREFIX } } })) === 0 && (await prisma.user.count({ where: { email: { startsWith: EMAIL_PREFIX } } })) === 0);
  }
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const userIds = (await prisma.user.findMany({ where: { email: { startsWith: EMAIL_PREFIX, endsWith: EMAIL_DOMAIN } }, select: { id: true } })).map((u) => u.id);
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const courseIds = (await prisma.course.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((c) => c.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  const requestIds = (await prisma.contentRequest.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((r) => r.id);
  await prisma.questionReport.deleteMany({ where: { questionId: { in: questionIds } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.examAssignment.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.contentRequest.deleteMany({ where: { id: { in: requestIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: [...examIds, ...courseIds, ...questionIds, ...requestIds] } } });
  if (userIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { entityType: "faculty", OR: userIds.map((id) => ({ before: { path: ["staffRemoved"], equals: id } })) } });
  }
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll redaction part 5 checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
