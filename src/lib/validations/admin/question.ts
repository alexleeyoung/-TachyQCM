import { z } from "zod";

import { IMAGE_ALT_MAX } from "@/lib/admin/content-image";
import {
  ANSWER_MAX,
  EXPLANATION_MAX,
  MAX_OPTIONS,
  normalizeOptions,
  OPTION_MAX,
  optionIssues,
  QUESTION_TYPES,
  STATEMENT_MAX,
  STATEMENT_MIN,
  type EditorQuestionType,
  type QuestionFormValues,
  type SavedOption,
} from "@/lib/admin/question-form";

const id = z.string().trim().min(1).max(40);

const IMAGE_URL_MAX = 1000;

/** "" → null; the alt text only goes with an image. */
export function imageFields(v: { imageUrl: string; imageAlt: string }): { imageUrl: string | null; imageAlt: string | null } {
  const imageUrl = v.imageUrl === "" ? null : v.imageUrl;
  return { imageUrl, imageAlt: imageUrl && v.imageAlt !== "" ? v.imageAlt : null };
}

/** Image of a question or a case, as the forms send it. */
export const imageInputSchema = {
  imageUrl: z.string().trim().max(IMAGE_URL_MAX).default(""),
  imageAlt: z.string().trim().max(IMAGE_ALT_MAX, `Le texte de l'image fait au plus ${IMAGE_ALT_MAX} caractères.`).default(""),
};

/**
 * The editor's fields, shared by the form (client) and the actions (server). Parsing also
 * normalizes: trimmed texts, options A… without the empty rows at the end, none for a QROC.
 */
export const questionFieldsSchema = z
  .object({
    type: z.enum(QUESTION_TYPES as [EditorQuestionType, ...EditorQuestionType[]], { error: "Choisis un type." }),
    courseId: z.string().trim().min(1, "Choisis un cours.").max(40),
    statement: z
      .string()
      .trim()
      .min(STATEMENT_MIN, `L'énoncé fait au moins ${STATEMENT_MIN} caractères.`)
      .max(STATEMENT_MAX, `L'énoncé fait au plus ${STATEMENT_MAX} caractères.`),
    options: z
      .array(z.object({ text: z.string().max(OPTION_MAX, `${OPTION_MAX} caractères au plus par proposition.`), isCorrect: z.boolean() }))
      .max(MAX_OPTIONS, `${MAX_OPTIONS} propositions au plus.`),
    answerText: z.string().trim().max(ANSWER_MAX, `La réponse modèle fait au plus ${ANSWER_MAX} caractères.`),
    explanation: z.string().trim().max(EXPLANATION_MAX, `L'explication fait au plus ${EXPLANATION_MAX} caractères.`),
    status: z.enum(["DRAFT", "PUBLISHED"]),
    // The URL is checked against the faculty's uploads by the service (isAllowedImageUrl)
    ...imageInputSchema,
  })
  .superRefine((v, ctx) => {
    if (v.type === "QROC") {
      if (v.answerText === "") ctx.addIssue({ code: "custom", path: ["answerText"], message: "La réponse modèle est obligatoire pour une QROC." });
      return;
    }
    for (const issue of optionIssues(v.type, v.options)) ctx.addIssue({ code: "custom", path: ["options"], message: issue.message });
  })
  .transform((v) => ({
    type: v.type,
    courseId: v.courseId,
    statement: v.statement,
    options: v.type === "QROC" ? [] : normalizeOptions(v.options),
    answerText: v.type === "QROC" ? v.answerText : null,
    explanation: v.explanation === "" ? null : v.explanation,
    status: v.status,
    ...imageFields(v),
  }));

export type QuestionSave = z.output<typeof questionFieldsSchema>;
export type { SavedOption };

/** "Enregistrer et envoyer en relecture": the draft enters the admin review queue (redaction part 2, S3). */
const sendToReview = z.boolean().default(false);

/** `caseId`: the question goes at the end of this clinical case (of the same exam). */
export const createQuestionSchema = z.object({ examId: id, caseId: id.optional(), values: questionFieldsSchema, sendToReview });

/**
 * `expectedUpdatedAt`: the version the form loaded (optimistic lock).
 * `confirmCorrection`: the admin accepted that past answers keep their grade (decision Q3).
 */
export const updateQuestionSchema = z.object({
  id,
  values: questionFieldsSchema,
  expectedUpdatedAt: z.iso.datetime(),
  confirmCorrection: z.boolean(),
  sendToReview,
});

export const deleteQuestionSchema = z.object({ id });

export const similarQuestionsSchema = z.object({
  examId: id,
  statement: z.string().max(STATEMENT_MAX),
  exceptId: id.optional(),
});

/** First message per field of the form (the editor shows them under each field). */
export function questionFormErrors(values: QuestionFormValues): Partial<Record<keyof QuestionFormValues, string>> {
  const parsed = questionFieldsSchema.safeParse(values);
  if (parsed.success) return {};
  const out: Partial<Record<keyof QuestionFormValues, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof QuestionFormValues;
    out[field] ??= issue.message;
  }
  return out;
}
