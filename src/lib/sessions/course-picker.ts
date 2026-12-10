// Pure rules of the QCM builder's course panel: search, quick filters,
// sort, "Tout / Aucun" on visible rows and the short "Ma sélection" tray.

import { normalizeSearch, searchTerms } from "@/lib/sessions/exam-filters";
import type { QuestionGroup } from "@/lib/sessions/filters";
import { masteryLevel } from "@/lib/sessions/insights";
import type { BuilderCourse, BuilderModule } from "@/types/session";

/** Search field from this many courses in the chosen modules. */
export const SEARCH_FROM = 10;
/** "Tout / Aucun" changing more courses than this offers "Annuler". */
export const UNDO_FROM = 10;
/** Courses shown per module in "Ma sélection" before "+ n autres". */
export const TRAY_LIMIT = 6;

export type CourseQuickFilter = "selected" | "hot" | "weak" | "unseen";
export type CourseSort = "program" | "name" | "questions" | "weakest";

export const QUICK_FILTERS: { key: CourseQuickFilter; label: string }[] = [
  { key: "selected", label: "Choisis" },
  { key: "hot", label: "Souvent tombés" },
  { key: "weak", label: "Faibles" },
  { key: "unseen", label: "Jamais vus" },
];

export const COURSE_SORTS: { key: CourseSort; label: string }[] = [
  { key: "program", label: "Programme" },
  { key: "name", label: "A → Z" },
  { key: "questions", label: "Plus de questions" },
  { key: "weakest", label: "Plus faibles d'abord" },
];

export interface CourseView {
  query: string;
  quick: CourseQuickFilter[];
  sort: CourseSort;
}

export const DEFAULT_VIEW: CourseView = { query: "", quick: [], sort: "program" };

export interface PickerContext {
  /** Matching questions per course under the current filters. */
  counts: Map<string, number>;
  selected: Set<string>;
  /** Courses with at least one question the student answered. */
  seen: Set<string>;
}

export interface CourseGroup {
  module: BuilderModule;
  courses: BuilderCourse[];
}

/** Courses where the student answered at least one question (from the builder's groups). */
export function seenCourseIds(groups: QuestionGroup[]): Set<string> {
  return new Set(groups.filter((g) => g.seen).map((g) => g.courseId));
}

function isWeak(course: BuilderCourse): boolean {
  return course.mastery !== null && masteryLevel(course.mastery.rate) === "low";
}

function passesQuick(course: BuilderCourse, quick: CourseQuickFilter[], ctx: PickerContext): boolean {
  return quick.every((key) => {
    switch (key) {
      case "selected":
        return ctx.selected.has(course.id);
      case "hot":
        return course.hot;
      case "weak":
        return isWeak(course);
      case "unseen":
        return !ctx.seen.has(course.id);
    }
  });
}

/** Every search word must appear in the course name (accent- and case-insensitive). */
export function matchesCourse(course: BuilderCourse, terms: string[], quick: CourseQuickFilter[], ctx: PickerContext): boolean {
  if (!passesQuick(course, quick, ctx)) return false;
  if (terms.length === 0) return true;
  const name = normalizeSearch(course.name);
  return terms.every((t) => name.includes(t));
}

export function sortCourses(courses: BuilderCourse[], sort: CourseSort, ctx: PickerContext): BuilderCourse[] {
  if (sort === "program") return courses;
  const list = [...courses];
  const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
  switch (sort) {
    case "name":
      return list.sort((a, b) => collator.compare(a.name, b.name));
    case "questions":
      return list.sort((a, b) => (ctx.counts.get(b.id) ?? 0) - (ctx.counts.get(a.id) ?? 0));
    case "weakest": {
      // Courses with a mastery first, weakest first; the others keep the program order
      const rate = (c: BuilderCourse) => c.mastery?.rate ?? Number.POSITIVE_INFINITY;
      return list.sort((a, b) => rate(a) - rate(b));
    }
  }
}

/** Rows to show, grouped by module. */
export function visibleGroups(modules: BuilderModule[], view: CourseView, ctx: PickerContext): CourseGroup[] {
  const terms = searchTerms(view.query);
  return modules
    .map((module) => ({
      module,
      courses: sortCourses(
        module.courses.filter((c) => matchesCourse(c, terms, view.quick, ctx)),
        view.sort,
        ctx,
      ),
    }))
    .filter((g) => g.courses.length > 0);
}

/** Ticks (on) or unticks the given rows, keeping the rest of the selection. */
export function setVisible(selected: string[], ids: string[], on: boolean): string[] {
  if (on) return [...new Set([...selected, ...ids])];
  const drop = new Set(ids);
  return selected.filter((id) => !drop.has(id));
}

/** Number of courses whose state would change. */
export function changedCount(selected: string[], ids: string[], on: boolean): number {
  const picked = new Set(selected);
  return ids.filter((id) => picked.has(id) !== on).length;
}

export interface TrayGroup {
  module: BuilderModule;
  /** Every course of the module is ticked (shown as one chip from 2 courses). */
  full: boolean;
  courses: BuilderCourse[];
  shown: BuilderCourse[];
  hidden: number;
}

/** "Ma sélection" by module: whole modules as one chip, else up to `limit` courses + "n autres". */
export function traySummary(modules: BuilderModule[], selected: string[], expanded: Set<string>, limit = TRAY_LIMIT): TrayGroup[] {
  const picked = new Set(selected);
  return modules.flatMap((module) => {
    const courses = module.courses.filter((c) => picked.has(c.id));
    if (courses.length === 0) return [];
    const full = courses.length === module.courses.length && courses.length > 1;
    const shown = full ? [] : expanded.has(module.id) ? courses : courses.slice(0, limit);
    return [{ module, full, courses, shown, hidden: full ? 0 : courses.length - shown.length }];
  });
}
