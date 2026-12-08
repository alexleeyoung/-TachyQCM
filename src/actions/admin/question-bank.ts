"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import {
  bulkChangeCourseSchema,
  bulkIdsSchema,
  restoreQuestionSchema,
  reviewPublishSchema,
  sendBackSchema,
} from "@/lib/validations/admin/question-bank";
import {
  bulkChangeCourse,
  bulkDelete,
  bulkPublish,
  bulkUnpublish,
  publishReviewed,
  restoreQuestion,
  sendBack,
} from "@/server/admin/question-bank";

// Question bank of the URL's faculty (admin part 7). Every id must belong to it (checked
// as a whole by the service). Publish / unpublish / delete / restore move the faculty's
// student caches; the rest only refreshes the admin page.

export const bulkPublishAction = facultyAction("question.publish", bulkIdsSchema, async (input, user, faculty) => {
  const result = await bulkPublish(user, faculty.id, input.ids);
  contentChanged(faculty.id);
  return result;
});

export const bulkUnpublishAction = facultyAction("question.publish", bulkIdsSchema, async (input, user, faculty) => {
  const result = await bulkUnpublish(user, faculty.id, input.ids);
  contentChanged(faculty.id);
  return result;
});

export const bulkChangeCourseAction = facultyAction("question.editOwn", bulkChangeCourseSchema, async (input, user, faculty) => {
  const result = await bulkChangeCourse(user, faculty.id, input.ids, input.courseId);
  if (result.touchedPublished) contentChanged(faculty.id);
  else refresh();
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

export const reviewPublishAction = facultyAction("question.publish", reviewPublishSchema, async (input, user, faculty) => {
  await publishReviewed(user, faculty.id, input.id, new Date(input.expectedUpdatedAt));
  contentChanged(faculty.id);
  return { id: input.id };
});

export const sendBackAction = facultyAction("question.publish", sendBackSchema, async (input, user, faculty) => {
  await sendBack(user, faculty.id, input.id, input.note, new Date(input.expectedUpdatedAt));
  refresh();
  return { id: input.id };
});
