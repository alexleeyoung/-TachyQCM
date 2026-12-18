"use client";

import { formFromAutosave, isBlankForm, type QuestionFormValues } from "@/lib/admin/question-form";

// The open form is kept on this device (per exam and question), so a crash or a closed tab
// loses nothing: "Saisie non enregistrée restaurée · Ignorer".

interface StoredDraft {
  values: QuestionFormValues;
  /** The question version the draft was typed on (null for a new question). */
  base: string | null;
}

export function localDraftKey(examId: string, questionId: string | null): string {
  return `tq_question_draft:${examId}:${questionId ?? "new"}`;
}

/** The typing saved for this form, if it was typed on the same version of the question. */
export function readLocalDraft(key: string, base: string | null): QuestionFormValues | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? "null") as StoredDraft | null;
    return stored && stored.base === base ? formFromAutosave(stored.values) : null;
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
