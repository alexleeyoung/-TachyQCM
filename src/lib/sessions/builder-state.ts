import type { QuestionKind } from "@/lib/question-types";
import {
  EMPTY_FILTERS,
  relaxFilter,
  type QuestionFilters,
  type QuestionPool,
  type RelaxKey,
  type SourceKind,
} from "@/lib/sessions/filters";

export type Timing = "PRACTICE" | "EXAM";

export interface BuilderState {
  name: string;
  /** Modules opened in the course picker, in the order they were chosen. */
  moduleIds: string[];
  filters: QuestionFilters;
  /** null = every matching question (default). */
  limit: number | null;
  timing: Timing;
  /** null = follow the time estimate. */
  timeLimit: number | null;
  shuffle: boolean;
}

/** Courses of each module, to keep modules and courses consistent. */
export type ModuleCourses = Map<string, string[]>;

/** A full setup applied at once (quick starts, last configuration). */
export interface Preset {
  courseIds: string[];
  pool?: QuestionPool;
  types?: QuestionKind[];
  yearFrom?: number | null;
  yearTo?: number | null;
  sourceKinds?: SourceKind[];
  limit?: number | null;
  shuffle?: boolean;
  timing?: Timing;
  timeLimit?: number | null;
}

export type BuilderAction =
  | { type: "name"; name: string }
  | { type: "toggleModule"; moduleId: string }
  | { type: "toggleCourse"; courseId: string }
  | { type: "setModuleCourses"; moduleId: string; all: boolean }
  | { type: "selectCourses"; courseIds: string[] }
  | { type: "setCourses"; courseIds: string[] }
  | { type: "pool"; pool: QuestionPool }
  | { type: "types"; types: QuestionKind[] }
  | { type: "yearFrom"; year: number | null }
  | { type: "yearTo"; year: number | null }
  | { type: "sourceKinds"; kinds: SourceKind[] }
  | { type: "relax"; key: RelaxKey }
  | { type: "limit"; limit: number | null }
  | { type: "timing"; timing: Timing }
  | { type: "timeLimit"; minutes: number | null }
  | { type: "shuffle"; shuffle: boolean }
  | { type: "preset"; preset: Preset };

/** Modules that contain at least one of the courses, in the structure's order. */
export function modulesOf(courseIds: string[], moduleCourses: ModuleCourses): string[] {
  const picked = new Set(courseIds);
  return [...moduleCourses].filter(([, ids]) => ids.some((id) => picked.has(id))).map(([moduleId]) => moduleId);
}

export function initialBuilderState(filters: QuestionFilters, moduleCourses: ModuleCourses): BuilderState {
  return {
    name: "",
    moduleIds: modulesOf(filters.courseIds, moduleCourses),
    filters,
    limit: null,
    timing: "PRACTICE",
    timeLimit: null,
    shuffle: false,
  };
}

function withCourses(state: BuilderState, courseIds: string[]): BuilderState {
  return { ...state, filters: { ...state.filters, courseIds }, limit: null };
}

function withFilters(state: BuilderState, patch: Partial<QuestionFilters>): BuilderState {
  // The match count changes: back to "all of them"
  return { ...state, filters: { ...state.filters, ...patch }, limit: null };
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function reduceSelection(state: BuilderState, action: BuilderAction, moduleCourses: ModuleCourses): BuilderState | null {
  const courses = state.filters.courseIds;
  switch (action.type) {
    case "toggleModule": {
      if (!state.moduleIds.includes(action.moduleId)) return { ...state, moduleIds: [...state.moduleIds, action.moduleId] };
      // Closing a module drops its courses from the selection
      const dropped = new Set(moduleCourses.get(action.moduleId) ?? []);
      return {
        ...withCourses(state, courses.filter((id) => !dropped.has(id))),
        moduleIds: state.moduleIds.filter((id) => id !== action.moduleId),
      };
    }
    case "toggleCourse":
      return withCourses(state, toggle(courses, action.courseId));
    case "setModuleCourses": {
      const ids = moduleCourses.get(action.moduleId) ?? [];
      const others = courses.filter((id) => !ids.includes(id));
      return withCourses(state, action.all ? [...others, ...ids] : others);
    }
    case "selectCourses": {
      const next = [...new Set([...courses, ...action.courseIds])];
      const moduleIds = [...new Set([...state.moduleIds, ...modulesOf(action.courseIds, moduleCourses)])];
      return { ...withCourses(state, next), moduleIds };
    }
    case "setCourses": {
      const moduleIds = [...new Set([...state.moduleIds, ...modulesOf(action.courseIds, moduleCourses)])];
      return { ...withCourses(state, action.courseIds), moduleIds };
    }
    default:
      return null;
  }
}

function reduceFilters(state: BuilderState, action: BuilderAction): BuilderState | null {
  const f = state.filters;
  switch (action.type) {
    case "pool":
      return withFilters(state, { pool: action.pool });
    case "types":
      return withFilters(state, { types: action.types });
    case "yearFrom":
      return withFilters(state, { yearFrom: action.year, yearTo: f.yearTo !== null && action.year !== null && f.yearTo < action.year ? action.year : f.yearTo });
    case "yearTo":
      return withFilters(state, { yearTo: action.year, yearFrom: f.yearFrom !== null && action.year !== null && f.yearFrom > action.year ? action.year : f.yearFrom });
    case "sourceKinds":
      return withFilters(state, { sourceKinds: action.kinds });
    case "relax":
      return { ...state, filters: relaxFilter(f, action.key), limit: null };
    default:
      return null;
  }
}

function applyPreset(state: BuilderState, p: Preset, moduleCourses: ModuleCourses): BuilderState {
  return {
    ...state,
    moduleIds: modulesOf(p.courseIds, moduleCourses),
    filters: {
      ...EMPTY_FILTERS,
      courseIds: p.courseIds,
      pool: p.pool ?? "ALL",
      types: p.types ?? [],
      yearFrom: p.yearFrom ?? null,
      yearTo: p.yearTo ?? null,
      sourceKinds: p.sourceKinds ?? [],
    },
    limit: p.limit ?? null,
    shuffle: p.shuffle ?? false,
    timing: p.timing ?? "PRACTICE",
    timeLimit: p.timeLimit ?? null,
  };
}

export function builderReducer(moduleCourses: ModuleCourses) {
  return (state: BuilderState, action: BuilderAction): BuilderState => {
    const selection = reduceSelection(state, action, moduleCourses);
    if (selection) return selection;
    const filtered = reduceFilters(state, action);
    if (filtered) return filtered;

    switch (action.type) {
      case "name":
        return { ...state, name: action.name };
      case "limit":
        return { ...state, limit: action.limit };
      case "timing":
        return { ...state, timing: action.timing };
      case "timeLimit":
        return { ...state, timeLimit: action.minutes };
      case "shuffle":
        return { ...state, shuffle: action.shuffle };
      case "preset":
        return applyPreset(state, action.preset, moduleCourses);
      default:
        return state;
    }
  };
}
