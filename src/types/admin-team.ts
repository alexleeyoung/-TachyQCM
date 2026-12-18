/** Who types an exam (T1). `doneAt` set: the sub admin marked it "Terminé". */
export interface ExamAssignee {
  id: string;
  /** "Amine B." */
  name: string;
  /** ISO date the exam was assigned. */
  assignedAt: string;
  /** ISO date, null while still being typed. */
  doneAt: string | null;
}

/** A sub admin of the faculty, as the assignment dialogs list them. */
export interface TeamMemberRef {
  id: string;
  name: string;
  email: string;
}

/** One row of the team page (T4). */
export interface TeamMemberStats extends TeamMemberRef {
  /** Assigned exams not marked done. */
  assignedOpen: number;
  /** Live questions they created in the faculty this Algiers week (from Monday) and this month. */
  thisWeek: number;
  thisMonth: number;
  /** Their live questions in the faculty. */
  published: number;
  openReports: number;
  /** ISO date of their latest audit row in this faculty, null when none. */
  lastActivity: string | null;
  /** Questions created per week, the 8 weeks of `TeamPage.weeks`, oldest first. */
  weekly: number[];
}

export interface TeamPage {
  members: TeamMemberStats[];
  /** Monday of each of the last 8 Algiers weeks ("2026-12-07"), oldest first. */
  weeks: string[];
}
