import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";
import type { Content } from "./content";
import type { Extras } from "./extras";
import type { People } from "./people";
import type { SessionRows } from "./sessions";

interface DemoData {
  people: People;
  content: Content;
  sessions: SessionRows;
  stats: Prisma.UserCourseStatCreateManyInput[];
  extras: Extras;
}

/** Each logical block is written in one transaction (all or nothing). */
export async function insertAll(prisma: PrismaClient, data: DemoData) {
  const { people, content, sessions, extras } = data;

  console.log("  • users, codes, payments, subscriptions");
  await prisma.$transaction([
    prisma.user.createMany({ data: people.users }),
    prisma.approvalCode.createMany({ data: people.codes }),
    prisma.payment.createMany({ data: people.payments }),
    prisma.subscription.createMany({ data: people.subscriptions }),
    prisma.account.createMany({ data: people.accounts }),
    prisma.staffFaculty.createMany({ data: people.staffFaculties }),
  ]);

  console.log("  • modules, courses, exams, clinical cases, questions, options");
  await prisma.$transaction([
    prisma.module.createMany({ data: content.modules }),
    prisma.course.createMany({ data: content.courses }),
    prisma.exam.createMany({ data: content.examRows }),
    prisma.clinicalCase.createMany({ data: content.clinicalCases }),
    prisma.question.createMany({ data: content.questionRows }),
    prisma.option.createMany({ data: content.optionRows }),
  ]);

  console.log("  • study sessions and answers");
  await prisma.$transaction([
    prisma.studySession.createMany({ data: sessions.sessions }),
    prisma.sessionCourse.createMany({ data: sessions.courses }),
    prisma.sessionExam.createMany({ data: sessions.exams }),
    prisma.sessionQuestion.createMany({ data: sessions.questions }),
  ]);

  console.log("  • course stats, favorites, notes, reports, audit logs");
  await prisma.$transaction([
    prisma.userCourseStat.createMany({ data: data.stats }),
    prisma.favorite.createMany({ data: extras.favorites }),
    prisma.questionNote.createMany({ data: extras.notes }),
    prisma.questionReport.createMany({ data: extras.reports }),
    prisma.auditLog.createMany({ data: extras.auditLogs }),
    prisma.facultyVisit.createMany({ data: extras.visits }),
    prisma.facultyInterest.createMany({ data: extras.interests }),
    prisma.questionComment.createMany({ data: extras.comments }),
    prisma.commentVote.createMany({ data: extras.commentVotes }),
  ]);
}
