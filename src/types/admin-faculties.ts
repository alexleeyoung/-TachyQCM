import type { FacultyRef } from "@/types/faculty";

/** An opened level of a faculty, as the card query returns it. */
export interface FacultyCardLevel {
  slug: string;
  name: string;
  unlocksAllYears: boolean;
  isActive: boolean;
}

/** One row of the faculty-cards query (`getFacultyCards`). */
export interface FacultyCardRow extends FacultyRef {
  isActive: boolean;
  sortOrder: number;
  /** JSON array of FacultyCardLevel (the driver may give it parsed or as text). */
  levels: unknown;
  published: number;
  drafts: number;
  activeSubscribers: number;
  pendingReceipts: number;
  /** People who left their email and weren't told yet. */
  interested: number;
}

/** A faculty card on `/admin`. */
export interface FacultyCard extends FacultyRef {
  isActive: boolean;
  /** "1A → 6A + Résidanat" (open levels, hidden ones left out); "" when none. */
  levelsLabel: string;
  /** Opened levels that are hidden from students. */
  hiddenLevels: number;
  published: number;
  drafts: number;
  activeSubscribers: number;
  pendingReceipts: number;
  /** Only for a faculty without any level open to students, else null. */
  interested: number | null;
}

export interface FacultyCardsData {
  cards: FacultyCard[];
  /** Pending receipts of every faculty (global "Paiements" badge). */
  pendingReceipts: number;
}

/** A level row of the "Années" tab: the global level, and this faculty's year when opened. */
export interface AdminFacultyYearRow {
  level: { id: string; name: string; slug: string; sortOrder: number; unlocksAllYears: boolean };
  year: AdminFacultyYear | null;
}

export interface AdminFacultyYear {
  id: string;
  priceDzd: number;
  promoPriceDzd: number | null;
  /** ISO; the first instant without the launch price. */
  promoEndsAt: string | null;
  isActive: boolean;
  modulesCount: number;
  /** Distinct users with a subscription running now (started, not expired). */
  activeSubscribers: number;
}

/** What blocks deleting an opened year: every count must be 0. */
export interface FacultyYearUsage {
  modules: number;
  subscriptions: number;
  codes: number;
  payments: number;
  receipts: number;
  sessions: number;
}

/** A global level on the "Niveaux" tab. */
export interface AdminLevel {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  unlocksAllYears: boolean;
  /** Faculties where it is opened (hidden ones included). */
  facultiesCount: number;
}
