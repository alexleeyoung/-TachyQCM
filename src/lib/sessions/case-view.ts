// Clinical case screen of the player (pure, tested): a case is one step,
// its questions are rows of an accordion.

import type { MapEntry, PlayerQuestion } from "@/types/player";

/** One screen of the player: a standalone question or a whole clinical case. */
export interface Step {
  /** Positions of the step, in order (one for a standalone question). */
  positions: number[];
  caseId: string | null;
}

/** Steps of the session, in order. */
export function caseSteps(entries: MapEntry[]): Step[] {
  const steps: Step[] = [];
  for (const e of entries) {
    const last = steps[steps.length - 1];
    if (e.caseId && last?.caseId === e.caseId) last.positions.push(e.position);
    else steps.push({ positions: [e.position], caseId: e.caseId });
  }
  return steps;
}

/** The step holding a position (undefined outside the session). */
export function stepOf(entries: MapEntry[], position: number): Step | undefined {
  return caseSteps(entries).find((s) => s.positions.includes(position));
}

/** Positions of the case holding `position`, or [] for a standalone question. */
export function casePositions(entries: MapEntry[], position: number): number[] {
  const step = stepOf(entries, position);
  return step?.caseId ? step.positions : [];
}

/** Has the student given something for this question (saved or only on screen)? */
export function hasLocalAnswer(q: PlayerQuestion | undefined): boolean {
  if (!q) return false;
  return q.answer.answered || q.answer.selected.length > 0 || q.answer.text.trim().length > 0;
}

/** Where "Question suivante" goes: the first position after this step (a case opens on its first unanswered row). */
export function nextStepPosition(entries: MapEntry[], position: number): number | null {
  const steps = caseSteps(entries);
  const i = steps.findIndex((s) => s.positions.includes(position));
  const next = steps[i + 1];
  if (i < 0 || !next) return null;
  return (next.caseId && entries.find((e) => next.positions.includes(e.position) && !e.answered)?.position) || next.positions[0];
}

/** Where "Précédente" goes: the previous step (a case opens on its last row). */
export function prevStepPosition(entries: MapEntry[], position: number): number | null {
  const steps = caseSteps(entries);
  const i = steps.findIndex((s) => s.positions.includes(position));
  const prev = i > 0 ? steps[i - 1] : undefined;
  return prev ? prev.positions[prev.positions.length - 1] : null;
}

/**
 * Rows open when a case screen is entered on `position`: the whole case in review
 * (only the wrong rows with the "Mes erreurs" filter), else the requested row.
 */
export function defaultOpenRows(entries: MapEntry[], position: number, opts: { completed: boolean; wrongOnly: boolean }): number[] {
  const positions = casePositions(entries, position);
  if (positions.length === 0) return [];
  if (!opts.completed) return [position];
  if (!opts.wrongOnly) return positions;
  const wrong = entries.filter((e) => positions.includes(e.position) && e.result === "wrong").map((e) => e.position);
  return wrong.length > 0 ? wrong : [position];
}

/** The next row of the case without an answer after `position` (then from the start), or null. */
export function nextUnansweredRow(positions: number[], questions: Record<number, PlayerQuestion>, position: number): number | null {
  const i = positions.indexOf(position);
  const order = [...positions.slice(i + 1), ...positions.slice(0, Math.max(0, i))];
  return order.find((p) => !hasLocalAnswer(questions[p])) ?? null;
}

export interface CaseProgress {
  total: number;
  /** Rows with an answer (saved or on screen). */
  answered: number;
  /** Rows corrected (practice) or with a result (review). */
  corrected: number;
  correct: number;
  /** Corrected rows waiting for the QROC self-assessment. */
  pending: number;
}

export function caseProgress(positions: number[], entries: MapEntry[], questions: Record<number, PlayerQuestion>): CaseProgress {
  const rows = entries.filter((e) => positions.includes(e.position));
  return {
    total: positions.length,
    answered: positions.filter((p) => hasLocalAnswer(questions[p]) || rows.find((e) => e.position === p)?.answered).length,
    corrected: rows.filter((e) => e.result !== null).length,
    correct: rows.filter((e) => e.result === "correct").length,
    pending: rows.filter((e) => e.result === "pending").length,
  };
}

/** Questions of the case still to correct (practice), and those of them without any answer. */
export function caseToCorrect(positions: number[], questions: Record<number, PlayerQuestion>) {
  const open = positions.map((p) => questions[p]).filter((q): q is PlayerQuestion => Boolean(q) && !q.correction && !q.answer.answered);
  return { open, empty: open.filter((q) => !hasLocalAnswer(q)) };
}

/** Status of one row header. */
export type RowStatus = "todo" | "answered" | "correct" | "wrong" | "pending";

export function rowStatus(entry: MapEntry | undefined, q: PlayerQuestion | undefined): RowStatus {
  if (entry?.result === "correct") return "correct";
  if (entry?.result === "wrong") return "wrong";
  if (entry?.result === "pending") return "pending";
  return hasLocalAnswer(q) || entry?.answered ? "answered" : "todo";
}

export const ROW_STATUS_TEXT: Record<RowStatus, string> = {
  todo: "non répondue",
  answered: "répondue",
  correct: "juste",
  wrong: "fausse",
  pending: "à auto-évaluer",
};

/** Time of a case split between its questions (whole seconds, the rest on the first ones). */
export function splitSeconds(total: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(Math.max(0, total) / count);
  const rest = Math.max(0, Math.round(total)) - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < rest ? 1 : 0));
}
