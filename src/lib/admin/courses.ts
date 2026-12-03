import { normalizeSearch } from "@/lib/sessions/exam-filters";

export const COURSE_NAME_MIN = 2;
export const COURSE_NAME_MAX = 120;
/** Most courses one paste can create. */
export const PASTE_MAX = 100;

/** Spaces collapsed, trimmed: the form a name is saved in. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

/** Comparison key: "Hypertension Artérielle " and "hypertension arterielle" are the same name. */
export function nameKey(name: string): string {
  return normalizeSearch(cleanName(name));
}

export type PastedLineStatus = "new" | "duplicate" | "exists" | "invalid";

export interface PastedLine {
  name: string;
  status: PastedLineStatus;
}

export interface ParsedCourseList {
  lines: PastedLine[];
  /** The names to create, in the pasted order. */
  toCreate: string[];
}

// Bullets and numbering copied from a syllabus: "- ", "• ", "1. ", "12) ", "a) "
const LIST_MARKER = /^(?:[-*•·–—]|\d{1,3}[.)-]|[a-zA-Z][.)])\s+/;

/**
 * One course per line. Empty lines are skipped, list markers removed, spaces
 * collapsed. A line is a `duplicate` when an earlier line has the same name,
 * `exists` when the module already has it (both accent- and case-insensitive),
 * `invalid` when too short or too long.
 */
export function parseCourseList(text: string, existing: readonly string[]): ParsedCourseList {
  const taken = new Set(existing.map(nameKey));
  const seen = new Set<string>();
  const lines: PastedLine[] = [];

  for (const raw of text.split(/\r?\n/)) {
    const name = cleanName(cleanName(raw).replace(LIST_MARKER, ""));
    if (!name) continue;
    const key = nameKey(name);
    let status: PastedLineStatus = "new";
    if (name.length < COURSE_NAME_MIN || name.length > COURSE_NAME_MAX) status = "invalid";
    else if (taken.has(key)) status = "exists";
    else if (seen.has(key)) status = "duplicate";
    seen.add(key);
    lines.push({ name, status });
  }

  return { lines, toCreate: lines.filter((l) => l.status === "new").map((l) => l.name) };
}

export interface CourseStat {
  answeredCount: number;
  correctCount: number;
  lastAnsweredAt: Date;
}

/**
 * A student's stats of two merged courses: counts added, the latest answer
 * date kept. The merge SQL (`mergeCourses`) applies the same rule.
 */
export function mergeStats(a: CourseStat, b: CourseStat): CourseStat {
  return {
    answeredCount: a.answeredCount + b.answeredCount,
    correctCount: a.correctCount + b.correctCount,
    lastAnsweredAt: a.lastAnsweredAt > b.lastAnsweredAt ? a.lastAnsweredAt : b.lastAnsweredAt,
  };
}

/** "21 questions, 4 sessions et 37 statistiques" (zero counts left out; "" when all are zero). */
export function describeCounts(parts: readonly [count: number, singular: string, pluralForm?: string][]): string {
  const words = parts
    .filter(([n]) => n > 0)
    .map(([n, singular, pluralForm]) => `${n} ${n > 1 ? (pluralForm ?? `${singular}s`) : singular}`);
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} et ${words[words.length - 1]}`;
}
