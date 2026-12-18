"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { assignExamsSchema, assignmentDoneSchema, examIdSchema } from "@/lib/validations/admin/team";
import { assignExams, setAssignmentDone, unassignExam } from "@/server/admin/team";

// Team follow-up of the URL's faculty (workspace part 5). Admins assign exams
// (structure.manage); sub admins mark their own done (editor.access, faculty checked by
// facultyAction). Nothing here changes what students see.

export const assignExamsAction = facultyAction("structure.manage", assignExamsSchema, async (input, user, faculty) => {
  const result = await assignExams(user.id, faculty.id, input.userId, input.examIds);
  refresh();
  return result;
});

export const unassignExamAction = facultyAction("structure.manage", examIdSchema, async (input, user, faculty) => {
  await unassignExam(user.id, faculty.id, input.examId);
  refresh();
  return null;
});

/** "Terminé" / "Rouvrir": the assignee only (admins too); the service checks the owner. */
export const setAssignmentDoneAction = facultyAction("editor.access", assignmentDoneSchema, async (input, user, faculty) => {
  await setAssignmentDone(user, faculty.id, input.examId, input.done);
  refresh();
  return null;
});
