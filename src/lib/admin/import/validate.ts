// Row checks of the import (admin part 8): the editor's rules (Part 5 Zod schema) plus the
// file's own (case numbering, duplicates inside the file, images to add afterwards). Pure:
// run on the server for the preview and again before saving.

import { nameKey } from "@/lib/admin/courses";
import { OPTION_COLUMNS, type ColumnKey } from "@/lib/admin/import/columns";
import type { RawRow, RowCells } from "@/lib/admin/import/parse";
import { OPTION_MAX, type EditorQuestionType, type SavedOption } from "@/lib/admin/question-form";
import { normalizeSearch } from "@/lib/sessions/exam-filters";
import { caseFieldsSchema } from "@/lib/validations/admin/cases";
import { questionFieldsSchema } from "@/lib/validations/admin/question";

export type IssueLevel = "error" | "warning";

export interface RowIssue {
  /** The cell it is about (null: the whole row). */
  column: ColumnKey | null;
  level: IssueLevel;
  message: string;
  /** Unknown course name: the preview offers "Créer le cours". */
  unknownCourse?: string;
}

/** A question ready to save (the row has no error). */
export interface ImportQuestion {
  type: EditorQuestionType;
  courseId: string;
  statement: string;
  options: SavedOption[];
  answerText: string | null;
  explanation: string | null;
}

export interface CheckInput extends RawRow {
  /** Left out of the import by the admin: not checked, not saved. */
  excluded?: boolean;
}

export interface CheckedRow {
  line: number;
  cells: RowCells;
  excluded: boolean;
  issues: RowIssue[];
  /** The `cas` number when valid. */
  caseNumber: number | null;
  /** Line of the first row of its case (rows of one case share it). */
  caseStart: number | null;
  /** The case's statement, from its first row. */
  caseStatement: string | null;
  /** Set when the row has no error. */
  question: ImportQuestion | null;
}

export interface CheckContext {
  moduleName: string;
  courses: readonly { id: string; name: string }[];
}

const MAX_CASE_NUMBER = 999;

export function hasError(row: Pick<CheckedRow, "issues">): boolean {
  return row.issues.some((i) => i.level === "error");
}

function error(column: ColumnKey | null, message: string, extra: Partial<RowIssue> = {}): RowIssue {
  return { column, level: "error", message, ...extra };
}

function warning(column: ColumnKey | null, message: string): RowIssue {
  return { column, level: "warning", message };
}

export function parseType(value: string): EditorQuestionType | null {
  const v = normalizeSearch(value).replace(/\s+/g, "").toUpperCase();
  return v === "QCM" || v === "QCS" || v === "QROC" ? v : null;
}

/** "AC", "a, c", "A+C", "A C" → ["A", "C"]; null when something else than A–E is in it. */
export function parseLetters(value: string): string[] | null {
  const compact = value.toUpperCase().replace(/[\s,;+/.|-]/g, "");
  if (!/^[A-E]*$/.test(compact)) return null;
  return [...new Set(compact)].sort();
}

/** Empty → null; "2" → 2; anything else → "invalid". */
export function parseCaseNumber(value: string): number | null | "invalid" {
  if (value === "") return null;
  if (!/^\d+$/.test(value)) return "invalid";
  const n = Number(value);
  return n >= 1 && n <= MAX_CASE_NUMBER ? n : "invalid";
}

// "ci-dessous", "ECG", "radiographie"…: the image is added in the editor after the import
const IMAGE_WORDS =
  /(^|[^a-z])(ci-dessous|ci-dessus|ci-contre|ci-joint|ecg|electrocardiogramme|radiographie|radio|scanner|tdm|irm|echographie|image|imagerie|photo|photographie|figure|schema|cliche)([^a-z]|$)/;

export function mentionsImage(text: string): boolean {
  return IMAGE_WORDS.test(normalizeSearch(text));
}

const IMAGE_HINT = "Mentionne une image : ajoute-la dans l'éditeur après l'import.";

function optionIssues(type: "QCM" | "QCS", cells: RowCells, correct: readonly string[]): RowIssue[] {
  const texts = OPTION_COLUMNS.map((c) => cells[c]);
  const issues: RowIssue[] = [];
  let last = -1;
  texts.forEach((t, i) => {
    if (t !== "") last = i;
  });
  texts.forEach((t, i) => {
    const col = OPTION_COLUMNS[i];
    if (t === "" && i < last) issues.push(error(col, "Proposition vide entre deux propositions : remplis-la ou décale les suivantes."));
    else if (t.length > OPTION_MAX) issues.push(error(col, `${OPTION_MAX} caractères au plus par proposition.`));
  });
  for (const letter of correct) {
    if (cells[letter as ColumnKey] === "") issues.push(error("reponses", `${letter} est dans les réponses mais la proposition ${letter} est vide.`));
  }
  if (texts.filter((t) => t !== "").length < 2) issues.push(error("A", "Au moins 2 propositions (colonnes A à E)."));

  const seen = new Map<string, string>();
  texts.forEach((t, i) => {
    if (t === "") return;
    const key = nameKey(t);
    const twin = seen.get(key);
    if (twin) issues.push(error(OPTION_COLUMNS[i], `Identique à la proposition ${twin}.`));
    else seen.set(key, OPTION_COLUMNS[i]);
  });

  if (type === "QCM" && correct.length === 0) issues.push(error("reponses", "Indique au moins une bonne réponse (ex. AC)."));
  if (type === "QCS" && correct.length === 0) issues.push(error("reponses", "Indique la bonne réponse (ex. B)."));
  if (type === "QCS" && correct.length > 1) issues.push(error("reponses", "Une QCS a une seule bonne réponse."));
  return issues;
}

const ANSWER_COLUMNS: ReadonlySet<ColumnKey> = new Set([...OPTION_COLUMNS, "reponses"]);

const SCHEMA_COLUMNS: Record<string, ColumnKey> = { statement: "enonce", answerText: "reponse_modele", explanation: "explication", options: "A" };

/** One row on its own: type, course, answers, then the editor's schema. */
function checkRow(row: CheckedRow, courseByKey: ReadonlyMap<string, string>, ctx: CheckContext): ImportQuestion | null {
  const { cells, issues } = row;
  const type = parseType(cells.type);
  if (!type) issues.push(error("type", cells.type === "" ? "Indique le type : QCM, QCS ou QROC." : `« ${cells.type} » : le type est QCM, QCS ou QROC.`));

  let courseId: string | null = null;
  if (cells.cours === "") issues.push(error("cours", "Indique le cours."));
  else {
    courseId = courseByKey.get(nameKey(cells.cours)) ?? null;
    if (!courseId) issues.push(error("cours", `Cours inconnu dans ${ctx.moduleName} : « ${cells.cours} ».`, { unknownCourse: cells.cours }));
  }

  const caseNumber = parseCaseNumber(cells.cas);
  if (caseNumber === "invalid") issues.push(error("cas", `Numéro de cas invalide : un nombre de 1 à ${MAX_CASE_NUMBER}, ou vide.`));
  else row.caseNumber = caseNumber;

  let correct: string[] = [];
  if (type === "QROC") {
    if (OPTION_COLUMNS.some((c) => cells[c] !== "")) issues.push(warning("A", "Propositions ignorées : une QROC n'en a pas."));
    if (cells.reponses !== "") issues.push(warning("reponses", "Ignoré pour une QROC : la réponse va dans « reponse_modele »."));
  } else if (type) {
    const letters = parseLetters(cells.reponses);
    if (!letters) issues.push(error("reponses", "Lettres A à E seulement (ex. AC)."));
    else {
      correct = letters;
      issues.push(...optionIssues(type, cells, correct));
    }
    if (cells.reponse_modele !== "") issues.push(warning("reponse_modele", "Ignoré : la réponse modèle est pour les QROC."));
  }

  if (mentionsImage(cells.enonce)) issues.push(warning("enonce", IMAGE_HINT));
  if (!type) return null;

  const optionsChecked = issues.some((i) => i.level === "error" && i.column !== null && ANSWER_COLUMNS.has(i.column));
  const parsed = questionFieldsSchema.safeParse({
    type,
    courseId: courseId ?? "unknown",
    statement: cells.enonce,
    options: OPTION_COLUMNS.map((c) => ({ text: cells[c], isCorrect: correct.includes(c) })),
    answerText: type === "QROC" ? cells.reponse_modele : "",
    explanation: cells.explication,
    status: "DRAFT",
    imageUrl: "",
    imageAlt: "",
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      if (field === "options" && optionsChecked) continue;
      const column = SCHEMA_COLUMNS[field] ?? null;
      // Same message once per cell
      if (!issues.some((i) => i.column === column && i.message === issue.message)) issues.push(error(column, issue.message));
    }
    return null;
  }
  if (!courseId) return null;
  const v = parsed.data;
  return { type: v.type, courseId, statement: v.statement, options: v.options, answerText: v.answerText, explanation: v.explanation };
}

/** Rows with the same `cas` number must follow each other; the first carries the case statement. */
function checkCases(rows: readonly CheckedRow[]): void {
  let current: { number: number; first: CheckedRow; statement: string } | null = null;
  const closed = new Set<number>();
  let highest = 0;
  let disorderShown = false;

  for (const row of rows) {
    const n = row.caseNumber;
    const caseText = row.cells.enonce_cas;
    if (n === null) {
      if (caseText !== "" && row.cells.cas === "") row.issues.push(error("enonce_cas", "Indique le numéro du cas dans la colonne « cas »."));
      if (current) closed.add(current.number);
      current = null;
      continue;
    }
    if (current && current.number === n) {
      if (caseText !== "" && nameKey(caseText) !== nameKey(current.statement)) {
        row.issues.push(error("enonce_cas", `Énoncé du cas différent de la ligne ${current.first.line} : laisse cette cellule vide sauf sur la première ligne du cas.`));
      }
      row.caseStart = current.first.line;
      row.caseStatement = current.statement;
      continue;
    }

    if (current) closed.add(current.number);
    if (closed.has(n)) row.issues.push(error("cas", `Le cas ${n} est coupé : ses lignes doivent se suivre.`));
    else if (n < highest && !disorderShown) {
      row.issues.push(warning("cas", "Cas numérotés dans le désordre : ils sont importés dans l'ordre du fichier."));
      disorderShown = true;
    }
    highest = Math.max(highest, n);

    if (caseText === "") row.issues.push(error("enonce_cas", "Énoncé du cas manquant : il va sur la première ligne du cas."));
    else {
      const parsed = caseFieldsSchema.safeParse({ statement: caseText, imageUrl: "", imageAlt: "" });
      if (!parsed.success) row.issues.push(error("enonce_cas", parsed.error.issues[0].message));
      if (mentionsImage(caseText)) row.issues.push(warning("enonce_cas", IMAGE_HINT));
    }
    current = { number: n, first: row, statement: caseText };
    row.caseStart = row.line;
    row.caseStatement = caseText;
  }
}

/** The same statement twice in the file (inside the same case statement for case questions). */
function checkDuplicates(rows: readonly CheckedRow[]): void {
  const seen = new Map<string, number>();
  for (const row of rows) {
    if (row.cells.enonce === "") continue;
    const key = `${row.caseStatement ? nameKey(row.caseStatement) : ""}|${nameKey(row.cells.enonce)}`;
    const first = seen.get(key);
    if (first !== undefined) row.issues.push(warning("enonce", `Même énoncé que la ligne ${first}.`));
    else seen.set(key, row.line);
  }
}

/** Every row checked; excluded rows are returned as they are, without checks. */
export function validateRows(rows: readonly CheckInput[], ctx: CheckContext): CheckedRow[] {
  const courseByKey = new Map(ctx.courses.map((c) => [nameKey(c.name), c.id]));
  const checked: CheckedRow[] = rows.map((r) => ({
    line: r.line,
    cells: r.cells,
    excluded: r.excluded === true,
    issues: [],
    caseNumber: null,
    caseStart: null,
    caseStatement: null,
    question: null,
  }));
  const included = checked.filter((r) => !r.excluded);
  const candidates = new Map(included.map((r) => [r, checkRow(r, courseByKey, ctx)]));
  checkCases(included);
  checkDuplicates(included);
  for (const row of included) row.question = hasError(row) ? null : (candidates.get(row) ?? null);
  return checked;
}

export interface ImportSummary {
  total: number;
  excluded: number;
  /** Included rows without error. */
  valid: number;
  /** Included rows with at least one error. */
  errors: number;
  /** Included rows with at least one warning. */
  warnings: number;
  /** Clinical cases among the valid rows. */
  cases: number;
}

export function summarize(rows: readonly CheckedRow[]): ImportSummary {
  const included = rows.filter((r) => !r.excluded);
  const valid = included.filter((r) => !hasError(r));
  return {
    total: rows.length,
    excluded: rows.length - included.length,
    valid: valid.length,
    errors: included.length - valid.length,
    warnings: included.filter((r) => r.issues.some((i) => i.level === "warning")).length,
    cases: new Set(valid.flatMap((r) => (r.caseStart === null ? [] : [r.caseStart]))).size,
  };
}

// ------------------------------------------------------------
// Blocks to save, in file order
// ------------------------------------------------------------

export type ImportBlock =
  | { kind: "question"; line: number; question: ImportQuestion }
  | { kind: "case"; statement: string; lines: number[]; questions: ImportQuestion[] };

/** Standalone questions and clinical cases (rows of one case together, in order). */
export function groupCases(rows: readonly CheckedRow[]): ImportBlock[] {
  const blocks: ImportBlock[] = [];
  let open: { start: number; block: Extract<ImportBlock, { kind: "case" }> } | null = null;
  for (const row of rows) {
    if (row.excluded || !row.question) continue;
    if (row.caseStart === null || row.caseStatement === null) {
      open = null;
      blocks.push({ kind: "question", line: row.line, question: row.question });
      continue;
    }
    if (open && open.start === row.caseStart) {
      open.block.lines.push(row.line);
      open.block.questions.push(row.question);
      continue;
    }
    const block = { kind: "case" as const, statement: row.caseStatement, lines: [row.line], questions: [row.question] };
    open = { start: row.caseStart, block };
    blocks.push(block);
  }
  return blocks;
}
