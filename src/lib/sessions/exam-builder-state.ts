// State of the "Session par examen" builder. Pure: unit-tested.

import type { Timing } from "@/lib/sessions/builder-state";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

export interface ExamBuilderState {
  name: string;
  /** Module chips (catalog filter only). Empty = every module. */
  moduleIds: string[];
  /** Chosen exams, in session order. */
  examIds: string[];
  timing: Timing;
  /** null = follow the time estimate. */
  timeLimit: number | null;
}

export type ExamBuilderAction =
  | { type: "name"; name: string }
  | { type: "toggleModule"; moduleId: string }
  | { type: "allModules" }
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
  moduleIds: [],
  examIds: [],
  timing: "PRACTICE",
  timeLimit: null,
};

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
    case "toggleModule": {
      const { moduleIds } = state;
      const next = moduleIds.includes(action.moduleId)
        ? moduleIds.filter((id) => id !== action.moduleId)
        : [...moduleIds, action.moduleId];
      // Exams already chosen stay chosen (E1): the chips only filter the catalog
      return { ...state, moduleIds: next };
    }
    case "allModules":
      return { ...state, moduleIds: [] };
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
