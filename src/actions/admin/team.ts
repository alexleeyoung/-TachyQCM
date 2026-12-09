"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import {
  assignExamsSchema,
  assignmentDoneSchema,
  completeRequestSchema,
  contentRequestSchema,
  createRequestedCourseSchema,
  examIdSchema,
  rejectRequestSchema,
} from "@/lib/validations/admin/team";
import {
  assignExams,
  completeRequest,
  createContentRequest,
  createRequestedCourse,
  rejectRequest,
  setAssignmentDone,
  unassignExam,
} from "@/server/admin/team";

// Team follow-up of the URL's faculty (workspace part 5). Admins assign exams and handle
// requests (structure.manage); sub admins only ask and mark their own exams done
// (editor.access, faculty checked by facultyAction). Nothing here changes what students
// see, except a course created for a request.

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

/** "Demander un examen / un cours" from the workspace. */
export const createContentRequestAction = facultyAction("question.create", contentRequestSchema, async (input, user, faculty) => {
  const result = await createContentRequest(user, faculty.id, input);
  refresh();
  return result;
});

export const completeRequestAction = facultyAction("structure.manage", completeRequestSchema, async (input, user, faculty) => {
  await completeRequest(user.id, faculty.id, input.id, input.resultId);
  refresh();
  return null;
});

export const rejectRequestAction = facultyAction("structure.manage", rejectRequestSchema, async (input, user, faculty) => {
  await rejectRequest(user.id, faculty.id, input.id, input.note);
  refresh();
  return null;
});

export const createRequestedCourseAction = facultyAction("structure.manage", createRequestedCourseSchema, async (input, user, faculty) => {
  const result = await createRequestedCourse(user.id, faculty.id, input.id, input.name);
  // A new course shows in the students' sidebar and builder
  contentChanged(faculty.id);
  return result;
});
