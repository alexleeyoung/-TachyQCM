// Audit log (admin part 13).

export type AuditActionName = "CREATE" | "UPDATE" | "DELETE" | "PUBLISH";

/** One `audit_logs` row as the pure code reads it (dates as ISO strings). */
export interface AuditRow {
  id: string;
  createdAt: string;
  actorId: string | null;
  action: AuditActionName;
  entityType: string;
  entityId: string;
  facultyId: string | null;
  before: unknown;
  after: unknown;
}

/**
 * Labels of everything the rows of one page point to, loaded by the server in a few queries
 * (`resolveAuditNames`). A missing id means the row it names was deleted since.
 */
export interface AuditNames {
  /** `deleted`: gone from the database, name read back from its own audit rows. */
  faculties: Record<string, { name: string; slug: string; color: string; deleted?: boolean }>;
  studyYears: Record<string, { name: string; short: string }>;
  /** "3A" + faculty, kept apart for "a ouvert 3A à Oran". */
  facultyYears: Record<string, { level: string; facultyId: string; facultyName: string; deleted?: boolean }>;
  modules: Record<string, { name: string; facultyYearId: string; deleted?: boolean }>;
  courses: Record<string, { name: string; moduleId: string; deleted?: boolean }>;
  /** "Cardiologie 2024 · P2 · Externat". */
  exams: Record<string, { label: string; facultyId: string }>;
  questions: Record<string, { excerpt: string; examId: string; deleted: boolean }>;
  cases: Record<string, { examId: string; deleted: boolean }>;
  imports: Record<string, { fileName: string; examId: string }>;
  proofs: Record<string, { userId: string | null; facultyYearId: string }>;
  subscriptions: Record<string, { userId: string; facultyYearId: string }>;
  /** Name, else email. */
  users: Record<string, { label: string; email: string }>;
}

export interface AuditActor {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
}

/** One line of the log: who, what, the sentence. */
export interface AuditListItem {
  id: string;
  createdAt: string;
  action: AuditActionName;
  entityType: string;
  entityId: string;
  faculty: { name: string; color: string } | null;
  /** null: the account was deleted (no job writes audit rows without an actor). */
  actor: AuditActor | null;
  summary: string;
}

export interface AuditPage {
  items: AuditListItem[];
  /** Cursor of the next (older) page; null on the last page. */
  nextCursor: string | null;
}

export interface AuditFilterOptions {
  faculties: { id: string; label: string }[];
  actors: { id: string; label: string }[];
}

/** A link to the entity, only when it still exists. */
export interface AuditEntityLink {
  href: string;
  label: string;
}

/** The diff sheet. */
export interface AuditEntryDetail extends AuditListItem {
  before: unknown;
  after: unknown;
  /** Labels for the ids found in before / after ("courseId" → "Bronchiolite"). */
  names: AuditNames;
  link: AuditEntityLink | null;
}
