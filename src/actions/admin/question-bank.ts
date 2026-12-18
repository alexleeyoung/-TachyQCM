"use server";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { bulkChangeCourseSchema, bulkIdsSchema, restoreQuestionSchema } from "@/lib/validations/admin/question-bank";
import { bulkChangeCourse, bulkDelete, restoreQuestion } from "@/server/admin/question-bank";

// Question bank of the URL's faculty (admin part 7). Every id must belong to it (checked
// as a whole by the service). Every question is live for students, so every action moves
// the faculty's student caches.

export const bulkChangeCourseAction = facultyAction("question.editOwn", bulkChangeCourseSchema, async (input, user, faculty) => {
  const result = await bulkChangeCourse(user, faculty.id, input.ids, input.courseId);
  contentChanged(faculty.id);
  return result;
});

export const bulkDeleteAction = facultyAction("question.editOwn", bulkIdsSchema, async (input, user, faculty) => {
  const result = await bulkDelete(user, faculty.id, input.ids);
  contentChanged(faculty.id);
  return result;
});

export const restoreQuestionAction = facultyAction("question.editOwn", restoreQuestionSchema, async (input, user, faculty) => {
  const result = await restoreQuestion(user, faculty.id, input.id);
  contentChanged(faculty.id);
  return result;
});
