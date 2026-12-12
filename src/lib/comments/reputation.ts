// Small reputation (comments part 4): the ▲ Utile a student received on their public comments
// and replies in one faculty give a tag next to their name.

export const REPUTATION_LEVELS = [
  { min: 200, label: "Référence" },
  { min: 50, label: "Contributeur confirmé" },
  { min: 10, label: "Contributeur" },
] as const;

export type ReputationLabel = (typeof REPUTATION_LEVELS)[number]["label"];

/** The tag earned with this many ▲, or null below the first level. */
export function reputationLevel(ups: number): ReputationLabel | null {
  return REPUTATION_LEVELS.find((l) => ups >= l.min)?.label ?? null;
}

/** "Encore 3 ▲ pour devenir Contributeur", or null at the top level. */
export function nextLevelText(ups: number): string | null {
  const next = [...REPUTATION_LEVELS].reverse().find((l) => ups < l.min);
  if (!next) return null;
  const left = next.min - ups;
  return `Encore ${left} ▲ pour devenir ${next.label}`;
}
