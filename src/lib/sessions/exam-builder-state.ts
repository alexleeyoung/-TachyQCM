// State of the "Session par examen" builder. Pure: unit-tested.

import type { Timing } from "@/lib/sessions/builder-state";
import {
  DEFAULT_EXAM_SORT,
  EMPTY_EXAM_FILTERS,
  SEARCH_MAX_LENGTH,
  toggleExamFilter,
  type ExamFilterKey,
  type ExamFilterToggle,
  type ExamFilters,
  type ExamRelaxKey,
  type ExamSort,
  type ExamUrlState,
} from "@/lib/sessions/exam-filters";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

export interface ExamBuilderState {
  name: string;
  /** Catalog filters (module chips included). They never remove chosen exams. */
  filters: ExamFilters;
  sort: ExamSort;
  /** Search text as typed (debounced by the page before filtering). */
  query: string;
  /** Chosen exams, in session order. */
  examIds: string[];
  timing: Timing;
  /** null = follow the time estimate. */
  timeLimit: number | null;
}

export type ExamBuilderAction =
  | { type: "name"; name: string }
  | { type: "toggleFilter"; toggle: ExamFilterToggle }
  /** Empties one filter ("Tous" for modules, × on an active chip group). */
  | { type: "clearFilter"; key: ExamFilterKey }
  /** "Tout effacer": every filter and the search; the sort and the selection stay. */
  | { type: "clearFilters" }
  /** One-tap fix of the empty state. */
  | { type: "relax"; key: ExamRelaxKey }
  | { type: "query"; query: string }
  | { type: "sort"; sort: ExamSort }
  | { type: "toggleExam"; examId: string }
  | { type: "removeExam"; examId: string }
  | { type: "moveExam"; examId: string; offset: -1 | 1 }
  | { type: "clearExams" }
  /** Puts back a previous selection ("Annuler" after "Effacer"). */
  | { type: "restoreExams"; examIds: string[] }
  | { type: "timing"; timing: Timing }
  | { type: "timeLimit"; minutes: number | null };

export const INITIAL_EXAM_BUILDER_STATE: ExamBuilderState = {
  name: "",
  filters: EMPTY_EXAM_FILTERS,
  sort: DEFAULT_EXAM_SORT,
  query: "",
  examIds: [],
  timing: "PRACTICE",
  timeLimit: null,
};

/** Starting state from the (already validated) URL. */
export function initialExamBuilderState(fromUrl?: ExamUrlState): ExamBuilderState {
  return fromUrl ? { ...INITIAL_EXAM_BUILDER_STATE, ...fromUrl } : INITIAL_EXAM_BUILDER_STATE;
}

export function isSelectionFull(examIds: string[]): boolean {
  return examIds.length >= MAX_SESSION_EXAMS;
}

function toggleExam(examIds: string[], examId: string): string[] {
  if (examIds.includes(examId)) return examIds.filter((id) => id !== examId);
  return isSelectionFull(examIds) ? examIds : [...examIds, examId];
}

function moveExam(examIds: string[], examId: string, offset: -1 | 1): string[] {
  const from = examIds.indexOf(examId);
  const to = from + offset;
  if (from === -1 || to < 0 || to >= examIds.length) return examIds;
  const next = [...examIds];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function examBuilderReducer(state: ExamBuilderState, action: ExamBuilderAction): ExamBuilderState {
  switch (action.type) {
    case "name":
      return { ...state, name: action.name };
    // Exams already chosen stay chosen (E1): filters only narrow the catalog
    case "toggleFilter":
      return { ...state, filters: toggleExamFilter(state.filters, action.toggle) };
    case "clearFilter":
      return { ...state, filters: { ...state.filters, [action.key]: [] } };
    case "clearFilters":
      return { ...state, filters: EMPTY_EXAM_FILTERS, query: "" };
    case "relax":
      return action.key === "search"
        ? { ...state, query: "" }
        : { ...state, filters: { ...state.filters, [action.key]: [] } };
    case "query":
      return { ...state, query: action.query.slice(0, SEARCH_MAX_LENGTH) };
    case "sort":
      return { ...state, sort: action.sort };
    case "toggleExam":
      return { ...state, examIds: toggleExam(state.examIds, action.examId), timeLimit: null };
    case "removeExam":
      return { ...state, examIds: state.examIds.filter((id) => id !== action.examId), timeLimit: null };
    case "moveExam":
      return { ...state, examIds: moveExam(state.examIds, action.examId, action.offset) };
    case "clearExams":
      return { ...state, examIds: [], timeLimit: null };
    case "restoreExams":
      return { ...state, examIds: [...new Set(action.examIds)].slice(0, MAX_SESSION_EXAMS), timeLimit: null };
    case "timing":
      return { ...state, timing: action.timing };
    case "timeLimit":
      return { ...state, timeLimit: action.minutes };
    default:
      return state;
  }
}
