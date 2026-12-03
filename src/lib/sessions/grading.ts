// Grading rules (overview, Business Rule 5). Pure: used by the server, the demo seed and the tests.

import type { ChoiceType } from "@/types/player";

/** QCS: the one selected option is correct. QCM: the selected set equals the correct set (all-or-nothing). */
export function gradeChoice(correctLabels: string[], selected: string[]): boolean {
  const picked = new Set(selected);
  return picked.size === correctLabels.length && correctLabels.every((l) => picked.has(l));
}

export type SelectionError = "empty" | "single" | "unknown" | "eliminated";

/** Checks a selection against the question's labels; null when valid. */
export function selectionError(
  type: ChoiceType,
  labels: string[],
  selected: string[],
  eliminated: string[] = [],
): SelectionError | null {
  if (selected.length === 0) return "empty";
  if (type === "QCS" && selected.length !== 1) return "single";
  if (new Set(selected).size !== selected.length || selected.some((l) => !labels.includes(l))) return "unknown";
  if (selected.some((l) => eliminated.includes(l))) return "eliminated";
  return null;
}

export const SELECTION_ERRORS: Record<SelectionError, string> = {
  empty: "Choisis au moins une option.",
  single: "Une seule réponse pour un QCS.",
  unknown: "Option inconnue. Recharge la page.",
  eliminated: "Une option barrée ne peut pas être choisie.",
};
