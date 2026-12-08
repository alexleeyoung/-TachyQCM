// Columns of the import file (admin part 8). Headers are French, matched without accents,
// case or spaces ("Énoncé cas" = "enonce_cas"), in any order.

import { normalizeSearch } from "@/lib/sessions/exam-filters";

export const COLUMN_KEYS = ["type", "cours", "cas", "enonce_cas", "enonce", "A", "B", "C", "D", "E", "reponses", "reponse_modele", "explication"] as const;
export type ColumnKey = (typeof COLUMN_KEYS)[number];

export const OPTION_COLUMNS = ["A", "B", "C", "D", "E"] as const satisfies readonly ColumnKey[];
export type OptionColumn = (typeof OPTION_COLUMNS)[number];

/** Without these the file can't be read. */
export const REQUIRED_COLUMNS: readonly ColumnKey[] = ["type", "cours", "enonce"];

/** What each column holds (template "Lisez-moi" sheet and the page's help). */
export const COLUMN_HELP: Record<ColumnKey, string> = {
  type: "QCM (plusieurs bonnes réponses), QCS (une seule) ou QROC (réponse courte).",
  cours: "Nom d'un cours du module de l'examen (accents et majuscules ignorés).",
  cas: "Facultatif. Numéro du cas clinique (1, 2…) : les lignes qui se suivent avec le même numéro forment un cas, dans l'ordre.",
  enonce_cas: "Énoncé du cas clinique, sur la première ligne du cas seulement.",
  enonce: "Énoncé de la question.",
  A: "Proposition A.",
  B: "Proposition B.",
  C: "Proposition C (facultative).",
  D: "Proposition D (facultative).",
  E: "Proposition E (facultative).",
  reponses: "Lettres des bonnes réponses, par exemple AC (QCM) ou B (QCS). Vide pour une QROC.",
  reponse_modele: "QROC seulement : la réponse attendue.",
  explication: "Facultatif. Explication montrée après la réponse.",
};

/** Field names in the preview ("Cours : Cours inconnu…"). */
export const COLUMN_LABELS: Record<ColumnKey, string> = {
  type: "Type",
  cours: "Cours",
  cas: "Cas",
  enonce_cas: "Énoncé du cas",
  enonce: "Énoncé",
  A: "Proposition A",
  B: "Proposition B",
  C: "Proposition C",
  D: "Proposition D",
  E: "Proposition E",
  reponses: "Réponses",
  reponse_modele: "Réponse modèle",
  explication: "Explication",
};

/** Column titles as written in the template and the export. */
export const COLUMN_TITLES: Record<ColumnKey, string> = {
  type: "type",
  cours: "cours",
  cas: "cas",
  enonce_cas: "enonce_cas",
  enonce: "enonce",
  A: "A",
  B: "B",
  C: "C",
  D: "D",
  E: "E",
  reponses: "reponses",
  reponse_modele: "reponse_modele",
  explication: "explication",
};

/** Other spellings seen in students' files (normalized form → column). */
const ALIASES: Record<string, ColumnKey> = {
  type: "type",
  type_question: "type",
  type_de_question: "type",
  cours: "cours",
  course: "cours",
  chapitre: "cours",
  cas: "cas",
  cas_clinique: "cas",
  numero_cas: "cas",
  numero_du_cas: "cas",
  n_cas: "cas",
  no_cas: "cas",
  enonce_cas: "enonce_cas",
  enonce_du_cas: "enonce_cas",
  enonce_cas_clinique: "enonce_cas",
  enonce: "enonce",
  question: "enonce",
  intitule: "enonce",
  reponses: "reponses",
  reponse: "reponses",
  bonnes_reponses: "reponses",
  bonne_reponse: "reponses",
  reponses_justes: "reponses",
  correction: "reponses",
  reponse_modele: "reponse_modele",
  reponse_type: "reponse_modele",
  reponse_attendue: "reponse_modele",
  explication: "explication",
  explications: "explication",
  commentaire: "explication",
};

for (const letter of OPTION_COLUMNS) {
  const l = letter.toLowerCase();
  ALIASES[l] = letter;
  ALIASES[`proposition_${l}`] = letter;
  ALIASES[`option_${l}`] = letter;
  ALIASES[`choix_${l}`] = letter;
}

/** "Énoncé  cas" → "enonce_cas"; "N° cas" → "n_cas". */
export function normalizeHeader(header: string): string {
  return normalizeSearch(header)
    .replace(/°/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export interface HeaderReport {
  /** Column → its index in the file. */
  indexes: Partial<Record<ColumnKey, number>>;
  /** Required columns not found: the file is refused. */
  missing: ColumnKey[];
  /** Non-empty headers that match no column (their cells are ignored). */
  ignored: string[];
  /** Headers found twice: only the first is read. */
  duplicated: string[];
}

export function mapHeaders(headers: readonly string[]): HeaderReport {
  const indexes: Partial<Record<ColumnKey, number>> = {};
  const ignored: string[] = [];
  const duplicated: string[] = [];
  headers.forEach((raw, index) => {
    const header = raw.trim();
    if (header === "") return;
    const key = ALIASES[normalizeHeader(header)];
    if (!key) return void ignored.push(header);
    if (indexes[key] !== undefined) return void duplicated.push(header);
    indexes[key] = index;
  });
  const missing = REQUIRED_COLUMNS.filter((k) => indexes[k] === undefined);
  return { indexes, missing, ignored, duplicated };
}

/** One message per header problem, shown above the preview. */
export function headerMessages(report: HeaderReport): { level: "error" | "warning"; message: string }[] {
  const out: { level: "error" | "warning"; message: string }[] = [];
  if (report.missing.length > 0) {
    out.push({ level: "error", message: `Colonnes obligatoires absentes : ${report.missing.join(", ")}. Pars du modèle à télécharger.` });
  }
  for (const header of report.ignored) {
    const extraOption = /^[f-z]$/i.test(normalizeHeader(header));
    out.push({
      level: "warning",
      message: extraOption ? `Colonne « ${header} » ignorée : 5 propositions au plus (A à E).` : `Colonne « ${header} » inconnue : ignorée.`,
    });
  }
  for (const header of report.duplicated) out.push({ level: "warning", message: `Colonne « ${header} » en double : seule la première est lue.` });
  return out;
}
