// Question editor rules (admin part 5), pure: shared by the form, the Zod schema and the tests.

import { nameKey } from "@/lib/admin/courses";

export type EditorQuestionType = "QCM" | "QCS" | "QROC";

export const QUESTION_TYPES: readonly EditorQuestionType[] = ["QCM", "QCS", "QROC"];
export const OPTION_LABELS = ["A", "B", "C", "D", "E"] as const;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS: number = OPTION_LABELS.length;

export const STATEMENT_MIN = 10;
export const STATEMENT_MAX = 4000;
export const OPTION_MAX = 1000;
export const ANSWER_MAX = 2000;
export const EXPLANATION_MAX = 8000;

/** One option row of the form: its label is its place (A = first row). */
export interface OptionRow {
  text: string;
  isCorrect: boolean;
}

export interface QuestionFormValues {
  type: EditorQuestionType;
  courseId: string;
  statement: string;
  /** Kept while the type is QROC, so switching back restores them; ignored on save. */
  options: OptionRow[];
  answerText: string;
  explanation: string;
  /** Public URL of the image ("" = none). */
  imageUrl: string;
  /** Screen-reader text of the image (optional). */
  imageAlt: string;
}

export interface SavedOption {
  label: string;
  text: string;
  isCorrect: boolean;
}

export function labelAt(index: number): string {
  return OPTION_LABELS[index] ?? "?";
}

export function emptyOptions(count = MAX_OPTIONS): OptionRow[] {
  return Array.from({ length: count }, () => ({ text: "", isCorrect: false }));
}

/** A new form; `keep` carries the type and course of the previous question ("Publier et suivante"). */
export function emptyForm(keep: Partial<Pick<QuestionFormValues, "type" | "courseId">> = {}): QuestionFormValues {
  return {
    type: keep.type ?? "QCM",
    courseId: keep.courseId ?? "",
    statement: "",
    options: emptyOptions(),
    answerText: "",
    explanation: "",
    imageUrl: "",
    imageAlt: "",
  };
}

/**
 * The autosaved form of this device, or null when it isn't one. Older autosaves load too:
 * without image fields (before admin part 6), or with a `status` (before direct publish).
 */
export function formFromAutosave(stored: unknown): QuestionFormValues | null {
  if (!stored || typeof stored !== "object") return null;
  const f = stored as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const valid =
    QUESTION_TYPES.includes(f.type as EditorQuestionType) &&
    [f.courseId, f.statement, f.answerText, f.explanation].every((v) => typeof v === "string") &&
    Array.isArray(f.options) &&
    f.options.length <= MAX_OPTIONS &&
    f.options.every((o) => o && typeof o.text === "string" && typeof o.isCorrect === "boolean");
  if (!valid) return null;
  return {
    type: f.type as EditorQuestionType,
    courseId: text(f.courseId),
    statement: text(f.statement),
    options: (f.options as OptionRow[]).map(({ text, isCorrect }) => ({ text, isCorrect })),
    answerText: text(f.answerText),
    explanation: text(f.explanation),
    imageUrl: text(f.imageUrl),
    imageAlt: text(f.imageAlt),
  };
}

/** Trimmed options, empty rows at the end dropped, labels A… in order (rows in the middle are kept for the checks). */
export function normalizeOptions(options: readonly OptionRow[]): SavedOption[] {
  const trimmed = options.map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect }));
  let end = trimmed.length;
  while (end > 0 && trimmed[end - 1].text === "" && !trimmed[end - 1].isCorrect) end--;
  return trimmed.slice(0, end).map((o, i) => ({ label: labelAt(i), ...o }));
}

/** QCM: at least one correct; QCS: exactly one. Null = valid. */
export function validateCorrectSet(type: EditorQuestionType, correctCount: number): string | null {
  if (type === "QCM" && correctCount < 1) return "Coche au moins une bonne réponse.";
  if (type === "QCS" && correctCount === 0) return "Coche la bonne réponse.";
  if (type === "QCS" && correctCount > 1) return "Une QCS a une seule bonne réponse.";
  return null;
}

export interface OptionIssue {
  /** Row index, or null for the whole list. */
  index: number | null;
  message: string;
}

/** Everything wrong with the options of a QCM / QCS (empty list = valid). */
export function optionIssues(type: EditorQuestionType, options: readonly OptionRow[]): OptionIssue[] {
  if (type === "QROC") return [];
  const rows = normalizeOptions(options);
  const issues: OptionIssue[] = [];
  if (rows.length > MAX_OPTIONS) issues.push({ index: null, message: `${MAX_OPTIONS} propositions au plus (A à E).` });
  rows.forEach((o, i) => {
    if (o.text === "") {
      issues.push({
        index: i,
        message: o.isCorrect && i === rows.length - 1 ? `${o.label} est cochée juste mais vide.` : `${o.label} est vide : remplis-la ou supprime-la.`,
      });
    } else if (o.text.length > OPTION_MAX) issues.push({ index: i, message: `${o.label} : ${OPTION_MAX} caractères au plus.` });
  });
  if (rows.filter((o) => o.text !== "").length < MIN_OPTIONS) issues.push({ index: null, message: `Au moins ${MIN_OPTIONS} propositions.` });

  const seen = new Map<string, string>();
  rows.forEach((o, i) => {
    if (o.text === "") return;
    const key = nameKey(o.text);
    const twin = seen.get(key);
    if (twin) issues.push({ index: i, message: `${o.label} est identique à ${twin}.` });
    else seen.set(key, o.label);
  });

  const correctSet = validateCorrectSet(type, rows.filter((o) => o.isCorrect).length);
  if (correctSet) issues.push({ index: null, message: correctSet });
  return issues;
}

export type ConvertResult =
  | { values: QuestionFormValues; choose?: undefined }
  /** QCM → QCS with several correct options: the editor asks which one to keep (`keepOnlyCorrect`). */
  | { values: QuestionFormValues; choose: string[] };

/** Switch type keeping what fits: statement, course, explanation, options (hidden for QROC), model answer. */
export function convertType(values: QuestionFormValues, to: EditorQuestionType): ConvertResult {
  if (to === values.type) return { values };
  let options = values.options;
  if (to !== "QROC" && options.length < MIN_OPTIONS) options = [...options, ...emptyOptions(MAX_OPTIONS - options.length)];
  const next = { ...values, type: to, options };
  if (to === "QCS") {
    const correct = options.flatMap((o, i) => (o.isCorrect ? [labelAt(i)] : []));
    if (correct.length > 1) return { values: next, choose: correct };
  }
  return { values: next };
}

/** QCS: only this option stays correct. */
export function keepOnlyCorrect(values: QuestionFormValues, label: string): QuestionFormValues {
  return { ...values, options: values.options.map((o, i) => ({ ...o, isCorrect: labelAt(i) === label })) };
}

/** Alt + letter: QCS behaves like a radio (one correct), QCM like checkboxes. */
export function toggleCorrect(values: QuestionFormValues, index: number): QuestionFormValues {
  if (index < 0 || index >= values.options.length) return values;
  const options = values.options.map((o, i) => {
    if (i === index) return { ...o, isCorrect: values.type === "QCS" ? true : !o.isCorrect };
    return values.type === "QCS" ? { ...o, isCorrect: false } : o;
  });
  return { ...values, options };
}

/** Removing a row moves the next ones up (C becomes B). */
export function removeOption(values: QuestionFormValues, index: number): QuestionFormValues {
  return { ...values, options: values.options.filter((_, i) => i !== index) };
}

export function addOption(values: QuestionFormValues): QuestionFormValues {
  if (values.options.length >= MAX_OPTIONS) return values;
  return { ...values, options: [...values.options, { text: "", isCorrect: false }] };
}

// ------------------------------------------------------------
// Paste: "A. … B. … C. …" or one option per line, as copied from a PDF
// ------------------------------------------------------------

// "A." "a)" "(B)" "C/" "D:" "E -": a dash only with a space after it ("B-bloquants" is not a marker)
const MARKER = (letter: string) => new RegExp(`(^|\\s)[(]?${letter}\\s*(?:[.)/:]|-(?=\\s))\\s*`, "i");
const LEADING_MARKER = /^\s*(?:[(]?[A-Ea-e]\s*(?:[.)/:]|-(?=\s))|[-•*](?=\s)|\d+\s*[.)])\s*/;

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** "A. x B. y" (inline or on lines): the texts, or null when the A, B markers aren't there. */
function splitByMarkers(text: string): string[] | null {
  const start = MARKER("A").exec(text);
  if (!start || text.slice(0, start.index).trim() !== "") return null;
  const parts: string[] = [];
  let from = start.index + start[0].length;
  for (const letter of OPTION_LABELS.slice(1)) {
    const rest = text.slice(from);
    const next = MARKER(letter).exec(rest);
    if (!next) break;
    parts.push(clean(rest.slice(0, next.index)));
    from += next.index + next[0].length;
  }
  if (parts.length === 0) return null;
  parts.push(clean(text.slice(from)));
  return parts;
}

/**
 * Pasted text that holds several options, split into their texts (at most 5);
 * null when it is a single option (the normal paste happens).
 */
export function splitPastedOptions(text: string): string[] | null {
  const byMarkers = splitByMarkers(text.trim());
  if (byMarkers) return byMarkers.slice(0, MAX_OPTIONS);
  const lines = text
    .split(/\r?\n/)
    .map((l) => clean(l.replace(LEADING_MARKER, "")))
    .filter((l) => l !== "");
  return lines.length >= 2 ? lines.slice(0, MAX_OPTIONS) : null;
}

/** Fills rows from `index` with the pasted texts (adding rows up to E); correct marks of replaced rows are cleared. */
export function applyPastedOptions(values: QuestionFormValues, index: number, texts: readonly string[]): QuestionFormValues {
  const options = [...values.options];
  texts.forEach((text, k) => {
    const i = index + k;
    if (i >= MAX_OPTIONS) return;
    options[i] = { text, isCorrect: false };
  });
  return { ...values, options };
}

// ------------------------------------------------------------
// Saved question ↔ form
// ------------------------------------------------------------

export function correctLabels(options: readonly SavedOption[]): string[] {
  return options.filter((o) => o.isCorrect).map((o) => o.label);
}

interface Graded {
  type: EditorQuestionType;
  options: readonly SavedOption[];
}

/**
 * Would a past answer be graded differently now (another type, or other correct labels)?
 * For an answered question the admin confirms: past answers keep their grade (decision Q3).
 */
export function correctionChanged(before: Graded, after: Graded): boolean {
  if (before.type !== after.type) return true;
  if (after.type === "QROC") return false;
  return correctLabels(before.options).join() !== correctLabels(after.options).join();
}

/** Position of a question appended at the end of the exam: after every standalone question and case. */
export function appendPosition(standalonePositions: readonly number[], casePositions: readonly number[]): number {
  return Math.max(0, ...standalonePositions, ...casePositions) + 1;
}

/** The form of a saved question: its options, then empty rows up to E. */
export function formFromSaved(q: {
  type: EditorQuestionType;
  courseId: string;
  statement: string;
  options: readonly SavedOption[];
  answerText: string | null;
  explanation: string | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
}): QuestionFormValues {
  const options = q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect }));
  const padded = q.type === "QROC" && options.length === 0 ? emptyOptions() : [...options, ...emptyOptions(Math.max(0, MIN_OPTIONS - options.length))];
  return {
    type: q.type,
    courseId: q.courseId,
    statement: q.statement,
    options: padded,
    answerText: q.answerText ?? "",
    explanation: q.explanation ?? "",
    imageUrl: q.imageUrl ?? "",
    imageAlt: q.imageAlt ?? "",
  };
}

/** Same content (autosave restore, unsaved-changes check). */
export function sameForm(a: QuestionFormValues, b: QuestionFormValues): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Nothing typed yet (an empty new form is never autosaved). */
export function isBlankForm(v: QuestionFormValues): boolean {
  return (
    v.statement.trim() === "" &&
    v.explanation.trim() === "" &&
    v.answerText.trim() === "" &&
    v.imageUrl === "" &&
    v.options.every((o) => o.text.trim() === "")
  );
}
