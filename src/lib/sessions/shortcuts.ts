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
  | { type: "help" };

interface KeyLike {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const LETTERS = ["A", "B", "C", "D", "E"];
const CONFIDENCE = { "1": "SURE", "2": "UNSURE", "3": "GUESS" } as const;

export function shortcutFor(e: KeyLike): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const upper = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (LETTERS.includes(upper)) return e.shiftKey ? { type: "eliminate", label: upper } : { type: "toggle", label: upper };
  if (e.key in CONFIDENCE) return { type: "confidence", level: CONFIDENCE[e.key as keyof typeof CONFIDENCE] };
  if (e.key === "Enter") return { type: "primary" };
  if (e.key === "ArrowLeft") return { type: "prev" };
  if (e.key === "ArrowRight") return { type: "next" };
  if (upper === "F") return { type: "flag" };
  if (upper === "M") return { type: "map" };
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
  { keys: ["?"], label: "Afficher les raccourcis" },
];
