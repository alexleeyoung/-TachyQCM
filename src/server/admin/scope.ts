import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { prisma } from "@/lib/prisma";

/**
 * Every admin action works inside the faculty of its URL (`/admin/<slug>/…`): an id from
 * another faculty, or one that no longer exists, is refused with this message.
 */
export const NOT_IN_FACULTY = "Introuvable dans cette faculté.";

type Db = Prisma.TransactionClient | typeof prisma;

export async function assertFacultyYearIn(db: Db, facultyId: string, facultyYearId: string): Promise<void> {
  const found = await db.facultyYear.findFirst({ where: { id: facultyYearId, facultyId }, select: { id: true } });
  if (!found) throw new AdminError(NOT_IN_FACULTY);
}

export async function assertModuleIn(db: Db, facultyId: string, moduleId: string): Promise<{ facultyYearId: string }> {
  const found = await db.module.findFirst({
    where: { id: moduleId, facultyYear: { facultyId } },
    select: { facultyYearId: true },
  });
  if (!found) throw new AdminError(NOT_IN_FACULTY);
  return found;
}

export async function assertExamIn(db: Db, facultyId: string, examId: string): Promise<void> {
  const found = await db.exam.findFirst({ where: { id: examId, module: { facultyYear: { facultyId } } }, select: { id: true } });
  if (!found) throw new AdminError(NOT_IN_FACULTY);
}

/** A question (not soft-deleted) of an exam of this faculty, with its exam and module. */
export async function assertQuestionIn(db: Db, facultyId: string, questionId: string): Promise<{ examId: string; moduleId: string }> {
  const found = await db.question.findFirst({
    where: { id: questionId, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    select: { examId: true, exam: { select: { moduleId: true } } },
  });
  if (!found) throw new AdminError(NOT_IN_FACULTY);
  return { examId: found.examId, moduleId: found.exam.moduleId };
}

/** A clinical case (not deleted) of an exam of this faculty, with its exam and module. */
export async function assertCaseIn(db: Db, facultyId: string, caseId: string): Promise<{ examId: string; moduleId: string }> {
  const found = await db.clinicalCase.findFirst({
    where: { id: caseId, deletedAt: null, exam: { module: { facultyYear: { facultyId } } } },
    select: { examId: true, exam: { select: { moduleId: true } } },
  });
  if (!found) throw new AdminError(NOT_IN_FACULTY);
  return { examId: found.examId, moduleId: found.exam.moduleId };
}

/** Prisma filter: rows of modules of this faculty. */
export function inFaculty(facultyId: string) {
  return { facultyYear: { facultyId } } as const;
}
