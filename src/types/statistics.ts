/** Questions of the bank seen by the student (statistics part 2). */
export interface Coverage {
  /** Distinct published questions answered at least once. */
  seen: number;
  /** Published, non-deleted questions. */
  total: number;
  /** "Mes erreurs": questions whose latest answer is wrong (the builder's MISTAKES pool). */
  wrong: number;
}

/** One course of the "Par module" list (statistics part 1). */
export interface CourseStat extends Coverage {
  id: string;
  name: string;
  moduleName: string;
  /** Every graded answer, repeats included (UserCourseStat). */
  answered: number;
  correct: number;
  /** Rounded %, null without any answer. */
  rate: number | null;
  /** Fewer than FEW_ANSWERS answers: greyed, never ranked as weak. */
  fewAnswers: boolean;
}

export interface ModuleStat extends Coverage {
  id: string;
  name: string;
  answered: number;
  correct: number;
  rate: number | null;
  /** Every answered course of the module has few answers. */
  fewAnswers: boolean;
  courses: CourseStat[];
}

export interface UntouchedModule {
  id: string;
  name: string;
  courseIds: string[];
  /** Published questions of the module. */
  total: number;
}

export interface ModuleStatistics {
  /** Modules with at least one answer, weakest first. */
  modules: ModuleStat[];
  /** Modules without any answer, in programme order ("Pas encore travaillé"). */
  untouched: UntouchedModule[];
  /** "À retravailler en priorité": up to 3 weakest courses with enough answers. */
  priority: CourseStat[];
  answered: number;
  correct: number;
  /** The whole year, untouched modules included. */
  coverage: Coverage;
}

/** One Algiers day of the "Régularité" chart (statistics part 3). */
export interface ActivityDay {
  /** "2026-12-14" */
  day: string;
  /** Graded answers of the selected year that day. */
  answered: number;
  correct: number;
  /** Rounded %, null without answers. */
  rate: number | null;
}

export interface Activity {
  /** The last 30 Algiers days, oldest first, today last (zeros included). */
  days: ActivityDay[];
  /** Answers over the 30 days. */
  answered: number;
  /** Monday-based week of today, Algiers time. */
  week: { activeDays: number; answered: number };
  /** Average `time_spent_sec` over the 30 days, rounded; null when no time was recorded. */
  averageSeconds: number | null;
  /** Global streak (every year and faculty), the same as the tile. */
  streak: number;
  /** Longest global streak over the last 365 days. */
  record: number;
}

export interface StatisticsSummary {
  answered: number;
  correct: number;
  rate: number | null;
  completedSessions: number;
  inProgressSessions: number;
  streakDays: number;
  coverage: Coverage;
}
