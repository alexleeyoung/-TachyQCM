// Desktop keyboard shortcuts of the player (pure mapping, tested).

export type ShortcutAction =
  | { type: "toggle"; label: string }
  | { type: "eliminate"; label: string }
  | { type: "confidence"; level: "SURE" | "UNSURE" | "GUESS" }
  | { type: "primary" }
  | { type: "prev" }
  | { type: "next" }
  | { type: "flag" }
  | { type: "map" }
  | { type: "help" }
  /** Open / close the comments of the current question (C is option C). */
  | { type: "comments" }
  /** Clinical case screen: open / close row N (1-based). */
  | { type: "row"; index: number };

interface KeyLike {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const LETTERS = ["A", "B", "C", "D", "E"];
const CONFIDENCE = { "1": "SURE", "2": "UNSURE", "3": "GUESS" } as const;

/** `caseRows`: number of rows when a clinical case is on screen (digits open rows instead of setting the confidence). */
export function shortcutFor(e: KeyLike, caseRows = 0): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const upper = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (LETTERS.includes(upper)) return e.shiftKey ? { type: "eliminate", label: upper } : { type: "toggle", label: upper };
  if (caseRows > 0 && /^[1-9]$/.test(e.key)) {
    const index = Number(e.key);
    return index <= caseRows ? { type: "row", index } : null;
  }
  if (e.key in CONFIDENCE) return { type: "confidence", level: CONFIDENCE[e.key as keyof typeof CONFIDENCE] };
  if (e.key === "Enter") return { type: "primary" };
  if (e.key === "ArrowLeft") return { type: "prev" };
  if (e.key === "ArrowRight") return { type: "next" };
  if (upper === "F") return { type: "flag" };
  if (upper === "M") return { type: "map" };
  if (upper === "O") return { type: "comments" };
  if (e.key === "?") return { type: "help" };
  return null;
}

export const SHORTCUT_HELP: { keys: string[]; label: string }[] = [
  { keys: ["A", "–", "E"], label: "Cocher / décocher une option" },
  { keys: ["⇧", "A", "–", "E"], label: "Barrer une option" },
  { keys: ["1", "2", "3"], label: "Sûr · Hésitant · Au hasard" },
  { keys: ["Entrée"], label: "Valider, puis question suivante" },
  { keys: ["←", "→"], label: "Question précédente / suivante" },
  { keys: ["F"], label: "Signaler pour révision" },
  { keys: ["M"], label: "Carte des questions" },
  { keys: ["O"], label: "Ouvrir / fermer les commentaires (question corrigée)" },
  { keys: ["?"], label: "Afficher les raccourcis" },
];

/** Cas clinique: digits open rows, letters act on the last opened row. */
export const CASE_SHORTCUT_HELP: { keys: string[]; label: string }[] = [
  { keys: ["1", "–", "9"], label: "Cas clinique : ouvrir / fermer la question N" },
  { keys: ["A", "–", "E"], label: "Cas clinique : cocher dans la dernière question ouverte" },
  { keys: ["Entrée"], label: "Cas clinique : voir les réponses du cas" },
];
