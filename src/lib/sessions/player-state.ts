// State of the session player (pure reducer, tested).

import { casePositions, defaultOpenRows, nextUnansweredRow } from "@/lib/sessions/case-view";
import type { MapFilter } from "@/lib/sessions/map";
import type { ConfidenceLevel, Correction, MapEntry, MapResult, PlayerData, PlayerQuestion, Timing } from "@/types/player";

export interface PlayerState {
  timing: Timing;
  completed: boolean;
  /** Current question; on a clinical case, the last opened row (top bar actions and keys act on it). */
  position: number;
  map: MapEntry[];
  questions: Record<number, PlayerQuestion>;
  /** Exam: local answer changed since the last save. */
  dirty: Record<number, boolean>;
  filter: MapFilter;
  /** Clinical case screen: positions of the open rows ([] on a standalone question). */
  openRows: number[];
}

export interface CaseCorrection {
  position: number;
  correction: Correction;
  result: MapResult;
}

export type PlayerAction =
  | { type: "goto"; position: number }
  | { type: "row"; position: number }
  | { type: "caseCorrected"; corrections: CaseCorrection[] }
  | { type: "loaded"; questions: PlayerQuestion[] }
  | { type: "toggle"; position: number; label: string }
  | { type: "eliminate"; position: number; label: string }
  | { type: "confidence"; position: number; level: ConfidenceLevel | null }
  | { type: "text"; position: number; text: string }
  | { type: "corrected"; position: number; correction: Correction; result: MapResult }
  | { type: "saved"; position: number; answered: boolean }
  | { type: "flag"; position: number; flagged: boolean }
  | { type: "favorite"; position: number; favorite: boolean }
  | { type: "note"; position: number; note: string | null }
  | { type: "filter"; filter: MapFilter };

export function initPlayerState(data: PlayerData): PlayerState {
  const completed = data.session.completedAt !== null;
  return {
    timing: data.session.timing,
    completed,
    position: data.startPosition,
    map: data.map,
    questions: Object.fromEntries(data.questions.map((q) => [q.position, q])),
    dirty: {},
    filter: "ALL",
    openRows: defaultOpenRows(data.map, data.startPosition, { completed, wrongOnly: false }),
  };
}

/** Moves to a position; entering another case resets its open rows, inside the same case the row opens. */
function goto(state: PlayerState, position: number): PlayerState {
  if (position < 1 || position > state.map.length) return state;
  const target = casePositions(state.map, position);
  if (target.length === 0) return { ...state, position, openRows: [] };
  if (target.includes(state.position)) {
    return { ...state, position, openRows: state.openRows.includes(position) ? state.openRows : [...state.openRows, position] };
  }
  return {
    ...state,
    position,
    openRows: defaultOpenRows(state.map, position, { completed: state.completed, wrongOnly: state.filter === "WRONG" }),
  };
}

function corrected(state: PlayerState, c: CaseCorrection): PlayerState {
  const next = updateQuestion(state, c.position, (x) => ({ ...x, correction: c.correction, answer: { ...x.answer, answered: true } }));
  return updateEntry({ ...next, dirty: { ...next.dirty, [c.position]: false } }, c.position, { answered: true, result: c.result });
}

/** C4: a first answer to a QCS of a case opens the next row without an answer. */
function autoAdvance(before: PlayerState, after: PlayerState, position: number): PlayerState {
  const q = after.questions[position];
  if (!q || q.type !== "QCS" || before.questions[position]?.answer.selected.length !== 0 || q.answer.selected.length === 0) return after;
  const positions = casePositions(after.map, position);
  if (positions.length === 0) return after;
  const next = nextUnansweredRow(positions, after.questions, position);
  if (next === null) return after;
  return { ...after, position: next, openRows: after.openRows.includes(next) ? after.openRows : [...after.openRows, next] };
}

/** Can the student still change the answer of this question? */
export function canEdit(state: Pick<PlayerState, "timing" | "completed">, q: PlayerQuestion): boolean {
  if (state.completed || q.correction) return false;
  return state.timing === "EXAM" || !q.answer.answered;
}

function updateQuestion(state: PlayerState, position: number, change: (q: PlayerQuestion) => PlayerQuestion, dirty = false): PlayerState {
  const q = state.questions[position];
  if (!q) return state;
  return {
    ...state,
    questions: { ...state.questions, [position]: change(q) },
    dirty: dirty ? { ...state.dirty, [position]: true } : state.dirty,
  };
}

function updateEntry(state: PlayerState, position: number, change: Partial<MapEntry>): PlayerState {
  return { ...state, map: state.map.map((e) => (e.position === position ? { ...e, ...change } : e)) };
}

function toggleLabel(q: PlayerQuestion, label: string): string[] {
  const { selected } = q.answer;
  if (selected.includes(label)) return selected.filter((l) => l !== label);
  return q.type === "QCS" ? [label] : [...selected, label].sort();
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case "goto":
      return goto(state, action.position);
    case "row": {
      if (!casePositions(state.map, state.position).includes(action.position)) return state;
      if (state.openRows.includes(action.position)) return { ...state, openRows: state.openRows.filter((p) => p !== action.position) };
      return { ...state, position: action.position, openRows: [...state.openRows, action.position] };
    }
    case "caseCorrected": {
      if (action.corrections.length === 0) return state;
      const next = action.corrections.reduce(corrected, state);
      return { ...next, openRows: casePositions(next.map, action.corrections[0].position) };
    }
    case "loaded": {
      // Never overwrite a question already here: it may hold local, unsaved choices
      const added = action.questions.filter((q) => !state.questions[q.position]);
      if (added.length === 0) return state;
      return { ...state, questions: { ...state.questions, ...Object.fromEntries(added.map((q) => [q.position, q])) } };
    }
    case "toggle": {
      const q = state.questions[action.position];
      if (!q || q.type === "QROC" || !canEdit(state, q) || q.answer.eliminated.includes(action.label)) return state;
      if (!q.options.some((o) => o.label === action.label)) return state;
      const next = updateQuestion(state, action.position, (x) => ({ ...x, answer: { ...x.answer, selected: toggleLabel(x, action.label) } }), true);
      return autoAdvance(state, next, action.position);
    }
    case "eliminate": {
      const q = state.questions[action.position];
      if (!q || q.type === "QROC" || !canEdit(state, q) || !q.options.some((o) => o.label === action.label)) return state;
      return updateQuestion(state, action.position, (x) => {
        const crossed = x.answer.eliminated.includes(action.label);
        return {
          ...x,
          answer: {
            ...x.answer,
            eliminated: crossed ? x.answer.eliminated.filter((l) => l !== action.label) : [...x.answer.eliminated, action.label].sort(),
            selected: crossed ? x.answer.selected : x.answer.selected.filter((l) => l !== action.label),
          },
        };
      }, true);
    }
    case "confidence": {
      const q = state.questions[action.position];
      if (!q || !canEdit(state, q)) return state;
      return updateQuestion(state, action.position, (x) => ({ ...x, answer: { ...x.answer, confidence: action.level } }), true);
    }
    case "text": {
      const q = state.questions[action.position];
      if (!q || q.type !== "QROC" || !canEdit(state, q)) return state;
      return updateQuestion(state, action.position, (x) => ({ ...x, answer: { ...x.answer, text: action.text } }), true);
    }
    case "corrected":
      return corrected(state, action);
    case "saved": {
      const next = updateQuestion(state, action.position, (x) => ({ ...x, answer: { ...x.answer, answered: action.answered } }));
      return updateEntry({ ...next, dirty: { ...next.dirty, [action.position]: false } }, action.position, { answered: action.answered });
    }
    case "flag":
      return updateEntry(state, action.position, { flagged: action.flagged });
    case "favorite":
      return updateQuestion(state, action.position, (x) => ({ ...x, favorite: action.favorite }));
    case "note":
      return updateQuestion(state, action.position, (x) => ({ ...x, note: action.note }));
    case "filter":
      return { ...state, filter: action.filter };
  }
}
