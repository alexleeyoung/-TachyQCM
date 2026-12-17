// Student statistics page (statistics part 1): pure shaping of the year's course counters.

import type { CourseStat, ModuleStat, ModuleStatistics } from "@/types/statistics";

/** Under this many answers a rate is greyed "peu de réponses" (the dashboard's weak-course rule). */
export const FEW_ANSWERS = 10;
/** Courses in the "À retravailler en priorité" card. */
export const PRIORITY_COURSES = 3;

export interface CourseCounts {
  courseId: string;
  answered: number;
  correct: number;
}

export interface StatsModule {
  id: string;
  name: string;
  courses: { id: string; name: string }[];
}

export function rateOf(correct: number, answered: number): number | null {
  return answered > 0 ? Math.round((correct / answered) * 100) : null;
}

/**
 * Weakest first: enough answers before few answers, then the lower rate, then the programme
 * order (the input order). Items without any answer come last, in programme order.
 */
function byWeakness<T extends { rate: number | null; fewAnswers: boolean }>(items: T[]): T[] {
  const rank = (i: T) => (i.rate === null ? 2 : i.fewAnswers ? 1 : 0);
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item) - rank(b.item) || (a.item.rate ?? 0) - (b.item.rate ?? 0) || a.index - b.index)
    .map((x) => x.item);
}

function shapeCourse(course: { id: string; name: string }, moduleName: string, counts: CourseCounts | undefined): CourseStat {
  const answered = counts?.answered ?? 0;
  const correct = counts?.correct ?? 0;
  return { id: course.id, name: course.name, moduleName, answered, correct, rate: rateOf(correct, answered), fewAnswers: answered < FEW_ANSWERS };
}

/** The "Par module" list, the untouched modules and the priority courses of one year. */
export function shapeModuleStats(modules: StatsModule[], counts: CourseCounts[]): ModuleStatistics {
  const byCourse = new Map(counts.map((c) => [c.courseId, c]));
  const shaped: ModuleStat[] = [];
  const untouched: ModuleStatistics["untouched"] = [];

  for (const mod of modules) {
    const courses = mod.courses.map((c) => shapeCourse(c, mod.name, byCourse.get(c.id)));
    const answered = courses.reduce((n, c) => n + c.answered, 0);
    if (answered === 0) {
      untouched.push({ id: mod.id, name: mod.name, courseIds: mod.courses.map((c) => c.id) });
      continue;
    }
    const correct = courses.reduce((n, c) => n + c.correct, 0);
    const fewAnswers = courses.every((c) => c.answered === 0 || c.fewAnswers);
    shaped.push({ id: mod.id, name: mod.name, answered, correct, rate: rateOf(correct, answered), fewAnswers, courses: byWeakness(courses) });
  }

  const priority = byWeakness(shaped.flatMap((m) => m.courses).filter((c) => !c.fewAnswers)).slice(0, PRIORITY_COURSES);
  return {
    modules: byWeakness(shaped),
    untouched,
    priority,
    answered: shaped.reduce((n, m) => n + m.answered, 0),
    correct: shaped.reduce((n, m) => n + m.correct, 0),
  };
}

/** QCM builder link of the selected year, filtered on these courses (faculty prefix added by FacultyLink). */
export function trainHref(yearSlug: string, courseIds: string[]): string {
  const params = new URLSearchParams({ year: yearSlug });
  if (courseIds.length === 1) params.set("course", courseIds[0]);
  else if (courseIds.length > 1) params.set("courses", courseIds.join(","));
  return `/sessions/new/qcm?${params.toString().replaceAll("%2C", ",")}`;
}
