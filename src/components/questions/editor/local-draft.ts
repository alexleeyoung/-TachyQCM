"use client";

import { isBlankForm, QUESTION_TYPES, type QuestionFormValues } from "@/lib/admin/question-form";

// The open form is kept on this device (per exam and question), so a crash or a closed tab
// loses nothing: "Brouillon local restauré · Ignorer".

interface StoredDraft {
  values: QuestionFormValues;
  /** The question version the draft was typed on (null for a new question). */
  base: string | null;
}

export function localDraftKey(examId: string, questionId: string | null): string {
  return `tq_question_draft:${examId}:${questionId ?? "new"}`;
}

function isFormValues(v: unknown): v is QuestionFormValues {
  if (!v || typeof v !== "object") return false;
  const f = v as Record<string, unknown>;
  return (
    QUESTION_TYPES.includes(f.type as QuestionFormValues["type"]) &&
    typeof f.courseId === "string" &&
    typeof f.statement === "string" &&
    typeof f.answerText === "string" &&
    typeof f.explanation === "string" &&
    (f.status === "DRAFT" || f.status === "PUBLISHED") &&
    Array.isArray(f.options) &&
    f.options.length <= 5 &&
    f.options.every((o) => o && typeof o.text === "string" && typeof o.isCorrect === "boolean")
  );
}

/** The draft saved for this form, if it was typed on the same version of the question. */
export function readLocalDraft(key: string, base: string | null): QuestionFormValues | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? "null") as StoredDraft | null;
    if (!stored || stored.base !== base || !isFormValues(stored.values)) return null;
    // Drafts typed before images existed (admin part 6) have no image fields
    const { imageUrl, imageAlt } = stored.values as Partial<QuestionFormValues>;
    return { ...stored.values, imageUrl: typeof imageUrl === "string" ? imageUrl : "", imageAlt: typeof imageAlt === "string" ? imageAlt : "" };
  } catch {
    return null;
  }
}

export function writeLocalDraft(key: string, values: QuestionFormValues, base: string | null): void {
  try {
    if (isBlankForm(values)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify({ values, base } satisfies StoredDraft));
  } catch {
    // Storage full or disabled: the form still works, only the safety net is gone
  }
}

export function clearLocalDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
