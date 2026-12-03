import type { PrismaClient } from "../../src/generated/prisma/client";
import { DEMO_PASSWORD } from "./context";
import type { People } from "./people";

async function tableCounts(prisma: PrismaClient) {
  const [
    users, subscriptions, approvalCodes, payments, devices, modules, courses, exams, clinicalCases,
    questions, options, studySessions, sessionQuestions, userCourseStats, favorites, notes, reports, auditLogs,
  ] = await Promise.all([
    prisma.user.count(), prisma.subscription.count(), prisma.approvalCode.count(), prisma.payment.count(),
    prisma.userDevice.count(), prisma.module.count(), prisma.course.count(), prisma.exam.count(),
    prisma.clinicalCase.count(), prisma.question.count(), prisma.option.count(), prisma.studySession.count(),
    prisma.sessionQuestion.count(), prisma.userCourseStat.count(), prisma.favorite.count(),
    prisma.questionNote.count(), prisma.questionReport.count(), prisma.auditLog.count(),
  ]);
  return {
    users, subscriptions, approval_codes: approvalCodes, payments, user_devices: devices, modules, courses, exams,
    clinical_cases: clinicalCases, questions, options, study_sessions: studySessions, session_questions: sessionQuestions,
    user_course_stats: userCourseStats, favorites, question_notes: notes, question_reports: reports, audit_logs: auditLogs,
  };
}

export async function printSummary(prisma: PrismaClient, people: People) {
  console.log("\nRows per table (whole database):");
  console.table(await tableCounts(prisma));

  console.log(`\nDemo logins (password for all: ${DEMO_PASSWORD}; google@ has no password):`);
  console.table(people.logins.map(({ email, role, situation }) => ({ email, role, situation })));
  console.log("  + 30 extra students: student01@tachyqcm.test … student30@tachyqcm.test");

  console.log("\nApproval codes to test by hand:");
  console.table({
    "Valide 3ème année": people.testCodes.valid3A,
    "Valide 5ème année": people.testCodes.valid5A,
    "Expiré (doit échouer)": people.testCodes.expired,
    "Valide Oran 3ème année": people.testCodes.oran3A,
  });
}
