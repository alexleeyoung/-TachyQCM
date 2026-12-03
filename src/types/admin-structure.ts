/** A level with one faculty's price and visibility (`id` = StudyYear id). */
export interface AdminStudyYear {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  priceDzd: number;
  unlocksAllYears: boolean;
  isActive: boolean;
  modulesCount: number;
  /** Distinct users with a subscription running now (started, not expired). */
  activeSubscribers: number;
}

/** A faculty year in the modules editor (`id` = FacultyYear id). */
export interface AdminYearChip {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

export interface AdminModule {
  id: string;
  name: string;
  sortOrder: number;
  coursesCount: number;
  /** Published, not deleted questions of all its courses. */
  publishedCount: number;
  examsCount: number;
}

export interface AdminCourse {
  id: string;
  moduleId: string;
  name: string;
  sortOrder: number;
  published: number;
  drafts: number;
  /** Every question pointing to it, soft-deleted ones included (they block a delete or a move). */
  questionsTotal: number;
  /** Distinct exams of its non-deleted questions. */
  examsCount: number;
  /** Sessions whose course filter includes it. */
  sessionsCount: number;
  /** Students with statistics on it. */
  statsCount: number;
}

export interface AdminYearTree {
  year: AdminYearChip;
  years: AdminYearChip[];
  modules: AdminModule[];
  /** Every course of the year, in display order within each module. */
  courses: AdminCourse[];
}
