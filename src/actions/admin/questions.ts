"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { contentChanged } from "@/actions/admin/revalidate";
import { createQuestionSchema, deleteQuestionSchema, similarQuestionsSchema, updateQuestionSchema } from "@/lib/validations/admin/question";
import { createQuestion, findSimilarQuestions, softDeleteQuestion, updateQuestion } from "@/server/admin/questions";

// Every action works in the faculty of the URL: an exam or question of another faculty is
// refused ("Introuvable dans cette faculté"); sub admins also need the faculty in their
// assignments (facultyAction) and edit only their own questions (service).

/** Students see only published questions: their caches move only when one is involved. */
function afterSave(facultyId: string, touchedPublished: boolean): void {
  if (touchedPublished) contentChanged(facultyId);
  else refresh();
}

export const createQuestionAction = facultyAction("question.create", createQuestionSchema, async (input, user, faculty) => {
  const result = await createQuestion(user, faculty.id, input.examId, input.values, new Date(), input.caseId ?? null, input.sendToReview);
  if (result.ok) afterSave(faculty.id, result.published);
  return result;
});

export const updateQuestionAction = facultyAction("question.editOwn", updateQuestionSchema, async (input, user, faculty) => {
  const result = await updateQuestion(user, faculty.id, input.id, input.values, new Date(input.expectedUpdatedAt), input.confirmCorrection, new Date(), input.sendToReview);
  if (result.ok) afterSave(faculty.id, result.published || result.wasPublished);
  return result;
});

export const deleteQuestionAction = facultyAction("question.editOwn", deleteQuestionSchema, async (input, user, faculty) => {
  const result = await softDeleteQuestion(user, faculty.id, input.id);
  afterSave(faculty.id, result.wasPublished);
  return result;
});

/** "⚠ 2 questions similaires" while typing (never blocks saving). */
export const similarQuestionsAction = facultyAction("question.create", similarQuestionsSchema, async (input, _user, faculty) => {
  return findSimilarQuestions(faculty.id, input.examId, input.statement, input.exceptId);
});
