// Student statistics page (statistics parts 1–3): pure shaping of the year's course counters,
// of the bank coverage and of the daily activity.

import { algiersDay } from "@/lib/streak";
import type { Activity, ActivityDay, Coverage, CourseStat, ModuleStat, ModuleStatistics } from "@/types/statistics";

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

// ------------------------------------------------------------
// Régularité (part 3)
// ------------------------------------------------------------

/** Days of the "Régularité" chart, today included. */
export const ACTIVITY_WINDOW_DAYS = 30;

/** One row of the activity query: graded answers of one Algiers day. */
export interface ActivityRow {
  day: string;
  answered: number;
  correct: number;
  /** Sum and count of the recorded `time_spent_sec`. */
  timeSum: number;
  timeCount: number;
}

function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** The first Algiers day of the chart (29 days before today). */
export function activityFirstDay(now: Date): string {
  return shiftDay(algiersDay(now), -(ACTIVITY_WINDOW_DAYS - 1));
}

/** Monday of the Algiers week holding `day`. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return shiftDay(day, -((weekday + 6) % 7));
}

/** The 30 days filled (zeros included), this week's numbers and the average time. */
export function shapeActivity(rows: ActivityRow[], now: Date, streak: { current: number; record: number }): Activity {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const first = activityFirstDay(now);
  const days: ActivityDay[] = Array.from({ length: ACTIVITY_WINDOW_DAYS }, (_, i) => {
    const day = shiftDay(first, i);
    const row = byDay.get(day);
    const answered = row?.answered ?? 0;
    const correct = row?.correct ?? 0;
    return { day, answered, correct, rate: rateOf(correct, answered) };
  });

  const monday = weekStart(algiersDay(now));
  const week = days.filter((d) => d.day >= monday && d.answered > 0);
  const inWindow = rows.filter((r) => r.day >= first);
  const timeCount = inWindow.reduce((n, r) => n + r.timeCount, 0);
  const timeSum = inWindow.reduce((n, r) => n + r.timeSum, 0);

  return {
    days,
    answered: days.reduce((n, d) => n + d.answered, 0),
    week: { activeDays: week.length, answered: week.reduce((n, d) => n + d.answered, 0) },
    averageSeconds: timeCount > 0 ? Math.round(timeSum / timeCount) : null,
    streak: streak.current,
    record: Math.max(streak.record, streak.current),
  };
}

const DAY_SHORT = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "Lun. 14 déc." (chart tooltip). */
export function activityDayLabel(day: string): string {
  const text = DAY_SHORT.format(new Date(`${day}T12:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "42 réponses · 71 %", "Aucune réponse". */
export function activityValueText(d: ActivityDay): string {
  if (d.answered === 0) return "Aucune réponse";
  const answers = `${d.answered.toLocaleString("fr-FR")} réponse${d.answered > 1 ? "s" : ""}`;
  return d.rate === null ? answers : `${answers} · ${d.rate} %`;
}

/** "48 s", "1 min", "1 min 12 s". */
export function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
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
