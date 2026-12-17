/** One course of the "Par module" list (statistics part 1). */
export interface CourseStat {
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

export interface ModuleStat {
  id: string;
  name: string;
  answered: number;
  correct: number;
  rate: number | null;
  /** Every answered course of the module has few answers. */
  fewAnswers: boolean;
  courses: CourseStat[];
}

export interface ModuleStatistics {
  /** Modules with at least one answer, weakest first. */
  modules: ModuleStat[];
  /** Modules without any answer, in programme order ("Pas encore travaillé"). */
  untouched: { id: string; name: string; courseIds: string[] }[];
  /** "À retravailler en priorité": up to 3 weakest courses with enough answers. */
  priority: CourseStat[];
  answered: number;
  correct: number;
}

export interface StatisticsSummary {
  answered: number;
  correct: number;
  rate: number | null;
  completedSessions: number;
  inProgressSessions: number;
  streakDays: number;
}
