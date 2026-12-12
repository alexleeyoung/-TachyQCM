import type { PrismaClient } from "../../src/generated/prisma/client";
import { STRUCTURE } from "../seed-data/structure";
import type { SeedModule } from "../seed-data/types";
import { DEMO_EMAIL_DOMAIN, SEED_BATCH_PREFIX, SEED_CHECKOUT_PREFIX } from "./context";

type ModuleKey = Pick<SeedModule, "faculty" | "year" | "name">;

async function findDemoIds(prisma: PrismaClient, demoModules: ModuleKey[]) {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DEMO_EMAIL_DOMAIN } }, select: { id: true } });
  const modules = await prisma.module.findMany({
    where: {
      OR: demoModules.map((m) => ({ name: m.name, facultyYear: { studyYear: { slug: m.year }, faculty: { slug: m.faculty ?? "alger" } } })),
    },
    select: { id: true },
  });
  const moduleIds = modules.map((m) => m.id);
  const questions = await prisma.question.findMany({
    where: { OR: [{ exam: { moduleId: { in: moduleIds } } }, { course: { moduleId: { in: moduleIds } } }] },
    select: { id: true },
  });
  return { userIds: users.map((u) => u.id), moduleIds, questionIds: questions.map((q) => q.id) };
}

/** Non-demo rows that point to demo content: never deleted, so the seed stops instead. */
async function findBlockers(prisma: PrismaClient, ids: Awaited<ReturnType<typeof findDemoIds>>) {
  const notDemoUser = { notIn: ids.userIds };
  const onDemoQuestion = { questionId: { in: ids.questionIds }, userId: notDemoUser };
  const onDemoModule = { moduleId: { in: ids.moduleIds } };

  const counts = {
    session_questions: await prisma.sessionQuestion.count({ where: { questionId: { in: ids.questionIds }, session: { userId: notDemoUser } } }),
    session_courses: await prisma.sessionCourse.count({ where: { course: onDemoModule, session: { userId: notDemoUser } } }),
    session_exams: await prisma.sessionExam.count({ where: { exam: onDemoModule, session: { userId: notDemoUser } } }),
    favorites: await prisma.favorite.count({ where: onDemoQuestion }),
    question_notes: await prisma.questionNote.count({ where: onDemoQuestion }),
    question_reports: await prisma.questionReport.count({ where: onDemoQuestion }),
    user_course_stats: await prisma.userCourseStat.count({ where: { course: onDemoModule, userId: notDemoUser } }),
  };
  return Object.entries(counts).filter(([, n]) => n > 0);
}

/** Deletes the previous demo data (marked rows only), in reverse dependency order. */
export async function cleanupDemoData(prisma: PrismaClient, demoModules: ModuleKey[] = STRUCTURE) {
  const ids = await findDemoIds(prisma, demoModules);
  const blockers = await findBlockers(prisma, ids);
  if (blockers.length > 0) {
    const list = blockers.map(([table, n]) => `${table} (${n})`).join(", ");
    throw new Error(`Non-demo rows point to demo content and were NOT deleted: ${list}. Remove them by hand, then rerun.`);
  }

  const users = { in: ids.userIds };
  const questions = { in: ids.questionIds };
  const modules = { in: ids.moduleIds };

  await prisma.$transaction([
    prisma.auditLog.deleteMany({ where: { actorId: users } }),
    prisma.facultyInterest.deleteMany({ where: { email: { endsWith: DEMO_EMAIL_DOMAIN } } }),
    prisma.questionReport.deleteMany({ where: { OR: [{ userId: users }, { questionId: questions }] } }),
    // Comments on demo questions go too, whoever wrote them (dev branch discussion only); votes cascade
    prisma.questionComment.deleteMany({ where: { OR: [{ userId: users }, { questionId: questions }] } }),
    prisma.questionNote.deleteMany({ where: { OR: [{ userId: users }, { questionId: questions }] } }),
    prisma.favorite.deleteMany({ where: { OR: [{ userId: users }, { questionId: questions }] } }),
    prisma.studySession.deleteMany({ where: { userId: users } }),
    prisma.userCourseStat.deleteMany({ where: { userId: users } }),
    prisma.subscription.deleteMany({ where: { userId: users } }),
    prisma.approvalCode.deleteMany({ where: { OR: [{ batchLabel: { startsWith: SEED_BATCH_PREFIX } }, { createdById: users }] } }),
    prisma.payment.deleteMany({ where: { checkoutId: { startsWith: SEED_CHECKOUT_PREFIX } } }),
    prisma.user.deleteMany({ where: { id: users } }),
    prisma.question.deleteMany({ where: { id: questions } }),
    prisma.questionImport.deleteMany({ where: { exam: { moduleId: modules } } }),
    prisma.clinicalCase.deleteMany({ where: { exam: { moduleId: modules } } }),
    prisma.exam.deleteMany({ where: { moduleId: modules } }),
    prisma.course.deleteMany({ where: { moduleId: modules } }),
    prisma.module.deleteMany({ where: { id: modules } }),
  ]);
  return { users: ids.userIds.length, modules: ids.moduleIds.length, questions: ids.questionIds.length };
}
