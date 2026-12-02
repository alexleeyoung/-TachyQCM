// Small pure rules for the course chips: "souvent tombé" and mastery.

/** Share of the year's courses flagged as "souvent tombé". */
const HOT_SHARE = 0.2;
/** A course must appear in at least this many distinct exams to be flagged. */
const HOT_MIN_EXAMS = 2;
/** Mastery is shown from this many answers on. */
export const MASTERY_MIN_ANSWERS = 5;

export interface CourseExamCount {
  courseId: string;
  examCount: number;
}

/**
 * Courses in the top 20 % of the year by number of distinct exams they
 * appeared in (ties at the threshold are all kept).
 */
export function hotCourseIds(counts: CourseExamCount[]): Set<string> {
  const eligible = counts.filter((c) => c.examCount >= HOT_MIN_EXAMS).sort((a, b) => b.examCount - a.examCount);
  if (eligible.length === 0) return new Set();
  const slots = Math.max(1, Math.round(counts.length * HOT_SHARE));
  const threshold = eligible[Math.min(slots, eligible.length) - 1].examCount;
  return new Set(eligible.filter((c) => c.examCount >= threshold).map((c) => c.courseId));
}

export type MasteryLevel = "low" | "medium" | "high";

/** red < 50 %, orange < 70 %, green ≥ 70 % (same thresholds as the dashboard). */
export function masteryLevel(rate: number): MasteryLevel {
  if (rate < 50) return "low";
  if (rate < 70) return "medium";
  return "high";
}

export interface CourseMastery {
  courseId: string;
  answered: number;
  rate: number;
}

/** The `count` weakest courses among `courseIds` (with enough answers), weakest first. */
export function weakestCourseIds(mastery: CourseMastery[], courseIds: Set<string>, count = 5): string[] {
  return mastery
    .filter((m) => courseIds.has(m.courseId) && m.answered >= MASTERY_MIN_ANSWERS)
    .sort((a, b) => a.rate - b.rate || b.answered - a.answered)
    .slice(0, count)
    .map((m) => m.courseId);
}
