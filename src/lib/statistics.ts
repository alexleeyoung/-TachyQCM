// Student statistics page (statistics parts 1–2): pure shaping of the year's course counters
// and of the bank coverage.

import type { Coverage, CourseStat, ModuleStat, ModuleStatistics } from "@/types/statistics";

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

const NO_COVERAGE: Coverage = { seen: 0, total: 0, wrong: 0 };

function shapeCourse(course: { id: string; name: string }, moduleName: string, counts: CourseCounts | undefined): CourseStat {
  const answered = counts?.answered ?? 0;
  const correct = counts?.correct ?? 0;
  return {
    id: course.id,
    name: course.name,
    moduleName,
    answered,
    correct,
    rate: rateOf(correct, answered),
    fewAnswers: answered < FEW_ANSWERS,
    ...NO_COVERAGE,
  };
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
      untouched.push({ id: mod.id, name: mod.name, courseIds: mod.courses.map((c) => c.id), total: 0 });
      continue;
    }
    const correct = courses.reduce((n, c) => n + c.correct, 0);
    const fewAnswers = courses.every((c) => c.answered === 0 || c.fewAnswers);
    shaped.push({
      id: mod.id,
      name: mod.name,
      answered,
      correct,
      rate: rateOf(correct, answered),
      fewAnswers,
      courses: byWeakness(courses),
      ...NO_COVERAGE,
    });
  }

  const priority = byWeakness(shaped.flatMap((m) => m.courses).filter((c) => !c.fewAnswers)).slice(0, PRIORITY_COURSES);
  return {
    modules: byWeakness(shaped),
    untouched,
    priority,
    answered: shaped.reduce((n, m) => n + m.answered, 0),
    correct: shaped.reduce((n, m) => n + m.correct, 0),
    coverage: NO_COVERAGE,
  };
}

/** Bank counts of one course, from the coverage query. */
export interface CourseCoverage extends Coverage {
  courseId: string;
}

function sumCoverage(items: Coverage[]): Coverage {
  return items.reduce((s, c) => ({ seen: s.seen + c.seen, total: s.total + c.total, wrong: s.wrong + c.wrong }), NO_COVERAGE);
}

/**
 * Adds seen / total / wrong to every course of `stats`, sums them per module (untouched ones
 * get their total) and for the year. A course missing from `coverage` has no published question.
 */
export function mergeCoverage(stats: ModuleStatistics, coverage: CourseCoverage[]): ModuleStatistics {
  const byCourse = new Map(coverage.map((c) => [c.courseId, c]));
  const of = (courseId: string): Coverage => {
    const c = byCourse.get(courseId);
    return c ? { seen: c.seen, total: c.total, wrong: Math.min(c.wrong, c.seen) } : NO_COVERAGE;
  };
  const withCourse = (course: CourseStat): CourseStat => ({ ...course, ...of(course.id) });

  const modules = stats.modules.map((m) => {
    const courses = m.courses.map(withCourse);
    return { ...m, courses, ...sumCoverage(courses) };
  });
  const untouched = stats.untouched.map((m) => ({ ...m, total: sumCoverage(m.courseIds.map(of)).total }));
  return {
    ...stats,
    modules,
    untouched,
    priority: stats.priority.map(withCourse),
    coverage: sumCoverage([...modules, ...untouched.map((m) => ({ ...NO_COVERAGE, total: m.total }))]),
  };
}

/**
 * Rounded share of the bank seen, null when there is no question. Never 100 while some are
 * left, never 0 once one is seen.
 */
export function coveragePercent(seen: number, total: number): number | null {
  if (total <= 0) return null;
  const pct = Math.round((seen / total) * 100);
  if (seen > 0 && pct === 0) return 1;
  if (seen < total && pct === 100) return 99;
  return pct;
}

/** QCM builder link with a pool ("Jamais vues", "Mes erreurs"), on one course or none. */
export function poolHref(yearSlug: string, pool: "UNSEEN" | "MISTAKES", courseId?: string): string {
  const params = new URLSearchParams({ year: yearSlug });
  if (courseId) params.set("course", courseId);
  params.set("pool", pool);
  return `/sessions/new/qcm?${params.toString()}`;
}

/** QCM builder link of the selected year, filtered on these courses (faculty prefix added by FacultyLink). */
export function trainHref(yearSlug: string, courseIds: string[]): string {
  const params = new URLSearchParams({ year: yearSlug });
  if (courseIds.length === 1) params.set("course", courseIds[0]);
  else if (courseIds.length > 1) params.set("courses", courseIds.join(","));
  return `/sessions/new/qcm?${params.toString().replaceAll("%2C", ",")}`;
}
