// Question map logic: cell states, filters, clinical-case groups, content blocks.

import type { MapEntry } from "@/types/player";

export type MapFilter = "ALL" | "UNANSWERED" | "FLAGGED" | "WRONG";

export function matchesFilter(entry: MapEntry, filter: MapFilter): boolean {
  if (filter === "UNANSWERED") return !entry.answered;
  if (filter === "FLAGGED") return entry.flagged;
  if (filter === "WRONG") return entry.result === "wrong";
  return true;
}

export function filterCounts(entries: MapEntry[]): Record<MapFilter, number> {
  return {
    ALL: entries.length,
    UNANSWERED: entries.filter((e) => !e.answered).length,
    FLAGGED: entries.filter((e) => e.flagged).length,
    WRONG: entries.filter((e) => e.result === "wrong").length,
  };
}

export type CellState = "correct" | "wrong" | "pending" | "answered" | "unanswered";

export function cellState(entry: MapEntry): CellState {
  if (entry.result === "correct") return "correct";
  if (entry.result === "wrong") return "wrong";
  if (entry.result === "pending") return "pending";
  return entry.answered ? "answered" : "unanswered";
}

const CELL_LABELS: Record<CellState, string> = {
  correct: "juste",
  wrong: "fausse",
  pending: "à auto-évaluer",
  answered: "répondue",
  unanswered: "non répondue",
};

export function cellLabel(entry: MapEntry, current: boolean): string {
  return [`Question ${entry.position}`, CELL_LABELS[cellState(entry)], entry.flagged && "signalée", current && "actuelle"]
    .filter(Boolean)
    .join(", ");
}

export interface CaseInfo {
  /** 1-based number of the case in the session. */
  caseNumber: number;
  /** 1-based index of the question in its case, and the case size. */
  index: number;
  total: number;
  first: boolean;
  last: boolean;
}

/** Position → clinical-case info, for the questions that belong to a case. */
export function caseInfoByPosition(entries: MapEntry[]): Map<number, CaseInfo> {
  const byCase = new Map<string, MapEntry[]>();
  for (const e of entries) {
    if (!e.caseId) continue;
    const list = byCase.get(e.caseId) ?? [];
    list.push(e);
    byCase.set(e.caseId, list);
  }
  const result = new Map<number, CaseInfo>();
  let caseNumber = 0;
  for (const list of byCase.values()) {
    caseNumber++;
    list.forEach((e, i) =>
      result.set(e.position, { caseNumber, index: i + 1, total: list.length, first: i === 0, last: i === list.length - 1 }),
    );
  }
  return result;
}

export const BLOCK_SIZE = 20;

/** Positions [from, to] of a content block, extended so a clinical case is never split. */
export function blockRange(entries: MapEntry[], from: number, size = BLOCK_SIZE): { from: number; to: number } {
  const max = entries.length;
  const start = Math.min(Math.max(1, from), Math.max(1, max));
  let to = Math.min(max, start + size - 1);
  const lastCase = entries[to - 1]?.caseId;
  while (lastCase && to < max && entries[to]?.caseId === lastCase) to++;
  return { from: start, to };
}

/** First position not loaded yet in the next `ahead` questions, or null. */
export function nextMissing(position: number, loaded: (p: number) => boolean, max: number, ahead = 5): number | null {
  for (let p = position; p <= Math.min(max, position + ahead); p++) if (!loaded(p)) return p;
  return null;
}
