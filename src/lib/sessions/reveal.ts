// How each option looks once the question is corrected.

export type OptionState = "correct-selected" | "wrong-selected" | "missed" | "neutral";

export function optionState(label: string, selected: string[], correctLabels: string[]): OptionState {
  const isSelected = selected.includes(label);
  const isCorrect = correctLabels.includes(label);
  if (isSelected) return isCorrect ? "correct-selected" : "wrong-selected";
  return isCorrect ? "missed" : "neutral";
}

export interface RevealSummary {
  found: number;
  totalCorrect: number;
  wrongSelected: number;
}

export function revealSummary(selected: string[], correctLabels: string[]): RevealSummary {
  return {
    found: selected.filter((l) => correctLabels.includes(l)).length,
    totalCorrect: correctLabels.length,
    wrongSelected: selected.filter((l) => !correctLabels.includes(l)).length,
  };
}

/** "2 bonnes réponses sur 3 trouvées · 1 option fausse cochée". */
export function revealDetail({ found, totalCorrect, wrongSelected }: RevealSummary): string {
  const parts = [`${found} bonne${found > 1 ? "s" : ""} réponse${found > 1 ? "s" : ""} sur ${totalCorrect} trouvée${found > 1 ? "s" : ""}`];
  if (wrongSelected > 0) parts.push(`${wrongSelected} option${wrongSelected > 1 ? "s" : ""} fausse${wrongSelected > 1 ? "s" : ""} cochée${wrongSelected > 1 ? "s" : ""}`);
  return parts.join(" · ");
}
