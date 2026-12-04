import "server-only";

import { cache } from "react";

import type { Role } from "@/lib/auth/devices";
import { prisma } from "@/lib/prisma";
import type { ExamPeriod } from "@/lib/sessions/exams";
import { kindLabel } from "@/lib/sessions/filters";

/** Items waiting for a staff member: receipts to review (admins) and open reports on questions. */
export interface StaffCounts {
  receipts: number;
  reports: number;
}

const NO_COUNTS: StaffCounts = { receipts: 0, reports: 0 };

/**
 * Admins: every pending receipt and open report. Sub admins: open reports on their own
 * questions. Students: nothing (no query). Once per request (switcher, sidebar, home).
 */
export const getStaffCounts = cache(async (userId: string, role: Role): Promise<StaffCounts> => {
  if (role === "USER") return NO_COUNTS;
  if (role === "ADMIN") {
    const [receipts, reports] = await Promise.all([
      prisma.paymentProof.count({ where: { status: "PENDING" } }),
      prisma.questionReport.count({ where: { status: "OPEN", question: { deletedAt: null } } }),
    ]);
    return { receipts, reports };
  }
  const reports = await prisma.questionReport.count({
    where: { status: "OPEN", question: { deletedAt: null, createdById: userId } },
  });
  return { receipts: 0, reports };
});

export function staffBadge(counts: StaffCounts): number {
  return counts.receipts + counts.reports;
}

export interface StaffUser {
  id: string;
  name: string;
  firstName: string;
  email: string;
  image: string | null;
  role: Role;
}

/** The menu and greeting data of a staff shell. */
export const getStaffUser = cache(async (userId: string): Promise<StaffUser> => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true, image: true, role: true },
  });
  const name = user.name ?? user.email.split("@")[0];
  return { id: userId, name, firstName: name.split(" ")[0], email: user.email, image: user.image, role: user.role };
});

export interface AdminHomeData extends StaffCounts {
  /** Questions written but not published yet. */
  drafts: number;
}

/** One faculty's admin home: its pending receipts, open reports and drafts. */
export async function getAdminHomeData(facultyId: string): Promise<AdminHomeData> {
  const inFaculty = { exam: { module: { facultyYear: { facultyId } } } };
  const [receipts, reports, drafts] = await Promise.all([
    prisma.paymentProof.count({ where: { status: "PENDING", facultyYear: { facultyId } } }),
    prisma.questionReport.count({ where: { status: "OPEN", question: { deletedAt: null, ...inFaculty } } }),
    prisma.question.count({ where: { status: "DRAFT", deletedAt: null, ...inFaculty } }),
  ]);
  return { receipts, reports, drafts };
}

export interface EditorLastExam {
  examYear: number;
  period: ExamPeriod;
  moduleName: string;
  sourceName: string;
  /** This staff member's questions in that exam. */
  questions: number;
}

export interface EditorHomeData {
  drafts: number;
  published: number;
  reports: number;
  /** The exam they last added or edited a question in. */
  lastExam: EditorLastExam | null;
}

/** The question workspace home: counts of the user's own questions. */
export async function getEditorHomeData(userId: string, role: Role): Promise<EditorHomeData> {
  const mine = { createdById: userId, deletedAt: null };
  const [byStatus, ownReports, last] = await Promise.all([
    prisma.question.groupBy({ by: ["status"], where: mine, _count: { _all: true } }),
    // Admins see every report in their badge; their workspace counts their own questions only
    role === "SUB_ADMIN"
      ? getStaffCounts(userId, role).then((c) => c.reports)
      : prisma.questionReport.count({ where: { status: "OPEN", question: mine } }),
    prisma.question.findFirst({
      where: mine,
      orderBy: { updatedAt: "desc" },
      select: {
        examId: true,
        exam: {
          select: { examYear: true, period: true, kind: true, module: { select: { name: true } } },
        },
      },
    }),
  ]);

  const count = (status: "DRAFT" | "PUBLISHED") => byStatus.find((g) => g.status === status)?._count._all ?? 0;
  const lastExam = last
    ? {
        examYear: last.exam.examYear,
        period: last.exam.period,
        moduleName: last.exam.module.name,
        sourceName: kindLabel(last.exam.kind),
        questions: await prisma.question.count({ where: { ...mine, examId: last.examId } }),
      }
    : null;

  return { drafts: count("DRAFT"), published: count("PUBLISHED"), reports: ownReports, lastExam };
}
