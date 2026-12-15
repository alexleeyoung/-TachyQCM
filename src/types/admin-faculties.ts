import type { LevelPlan } from "@/lib/admin/copy-structure";
import type { FacultyUsage } from "@/lib/admin/faculties";
import type { FacultyRef } from "@/types/faculty";

/** A row of the "Facultés" tab (and the faculty page's identity card). */
export interface AdminFacultyRow extends FacultyRef {
  isActive: boolean;
  sortOrder: number;
  /** "1A → 6A + Résidanat": levels proposed to students; "" when none. */
  levelsLabel: string;
  /** Opened levels proposed to students (A7: "Prévenir" needs one). */
  openYears: number;
  activeSubscribers: number;
  usage: FacultyUsage;
  /** People who left their email and weren't told yet. */
  pendingInterests: number;
}

export interface FacultyInterestRow {
  id: string;
  /** "a***@gmail.com" */
  email: string;
  createdAt: string;
  notifiedAt: string | null;
}

/** A sub admin of a faculty's "Équipe" section, with their own questions in that faculty. */
export interface FacultyStaffMember {
  id: string;
  name: string | null;
  email: string;
  /** ISO date of the assignment. */
  assignedAt: string;
  drafts: number;
  published: number;
}

export interface FacultyInterests {
  total: number;
  pending: number;
  /** The latest 20, emails masked. */
  latest: FacultyInterestRow[];
}

/** Result of one "Prévenir" call: it stops after a time budget, the client calls again for the rest. */
export interface NotifyResult {
  sent: number;
  remaining: number;
  /** Set when an email failed: the loop stopped there. */
  error: string | null;
}

/** A faculty the structure can be copied from, with its opened levels. */
export interface CopySource {
  id: string;
  name: string;
  /** Levels with modules; `openHere`: also opened in the target faculty (else "Ouvre d'abord cette année"). */
  levels: { studyYearId: string; name: string; openHere: boolean }[];
}

/** One level of the copy preview. */
export interface CopyLevelPreview {
  studyYearId: string;
  name: string;
  plan: LevelPlan;
}

export interface CopyResult {
  modules: number;
  courses: number;
}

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
  /** Open reports, and those saying the correction is wrong (G6). */
  openReports: number;
  wrongAnswerReports: number;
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
  openReports: number;
  wrongAnswerReports: number;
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
  /** Current price of this level in the OTHER visible faculties where it is open (V4 warning). */
  otherPrices: LevelPrice[];
}

/** What a level costs now in one faculty (launch price included). */
export interface LevelPrice {
  facultyId: string;
  facultyName: string;
  studyYearId: string;
  price: number;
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
