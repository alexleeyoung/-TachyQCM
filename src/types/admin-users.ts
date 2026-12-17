import type { PageWindow } from "@/lib/admin/table-url";
import type { Role } from "@/lib/auth/roles";
import type { TransferSearchResult } from "@/types/admin-subscriptions";

/**
 * Abonné (a paid period running now), En essai (free trial running), Expiré (only past or future
 * paid periods), Essai terminé (only a trial, over), Jamais abonné.
 */
export type UserStatus = "subscribed" | "trial" | "expired" | "trialEnded" | "never";

/** "3A · Oran" chip of a running subscription ("3A · Alger · essai" for a trial). */
export interface UserYearChip {
  label: string;
  facultyColor: string;
  /** Free trial: its end (ISO), for the time left in the tooltip. */
  trialEndsAt: string | null;
}

export interface UserListRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  emailVerified: boolean;
  /** ISO dates. */
  createdAt: string;
  lastActivityAt: string | null;
  /** A student holding their account on a device right now. */
  connected: boolean;
  status: UserStatus;
  years: UserYearChip[];
  /** Sub admins: names of their assigned faculties. */
  staffFaculties: string[];
}

export interface UserListResult {
  rows: UserListRow[];
  total: number;
  window: PageWindow;
  faculties: { id: string; label: string }[];
  levels: { id: string; label: string }[];
}

export interface UsersSummary {
  users: number;
  subscribers: number;
  /** Users whose free trial runs now and who have no paid period running (never in `subscribers`). */
  trials: number;
}

// ------------------------------------------------------------
// User page
// ------------------------------------------------------------

export type PeriodStatus = "active" | "upcoming" | "expired";

/** Where a period comes from, with what the page links to. */
export type PeriodOrigin =
  | { kind: "code"; code: string; batchLabel: string | null; batchHref: string }
  | { kind: "receipt"; proofId: string }
  | { kind: "payment" }
  | { kind: "trial" }
  | { kind: "grant"; by: string | null; reason: string | null }
  | { kind: "transfer"; by: string | null; from: string | null };

export interface PeriodRow {
  id: string;
  /** "3A · Oran". */
  label: string;
  status: PeriodStatus;
  /** ISO dates. */
  startsAt: string;
  expiresAt: string;
  origin: PeriodOrigin;
  /** Ended or shortened by an admin (reason from the audit row). */
  ended: { reason: string; by: string | null; at: string } | null;
  /** Running periods only: the same level opened by visit elsewhere ("3A · Oran"). */
  opensAlso: string[];
  /** A paid period starting exactly at the end of a trial of the same year ("Après l'essai", T7). */
  afterTrial: boolean;
}

export interface SubscriptionGroup {
  facultyId: string;
  name: string;
  color: string;
  hidden: boolean;
  /** Newest first (future renewals on top). */
  periods: PeriodRow[];
}

export interface ActivityNumbers {
  answered: number;
  correct: number;
  sessions: number;
}

export interface UserActivity {
  total: ActivityNumbers;
  byFaculty: (ActivityNumbers & { facultyId: string; name: string; color: string })[];
  /** Global, like the dashboard (Algiers days). */
  streakDays: number;
  lastActivityAt: string | null;
}

export interface UserProof {
  id: string;
  label: string;
  amountDzd: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

export interface UserCode {
  code: string;
  label: string;
  batchLabel: string | null;
  batchHref: string;
  usedAt: string;
}

export interface UserPayment {
  id: string;
  label: string;
  amountDzd: number;
  status: "PENDING" | "PAID" | "FAILED" | "CANCELED";
  createdAt: string;
}

/** What a deletion removes and what stays (counts for the dialog and the audit row). */
export interface DeletionCounts {
  sessions: number;
  answers: number;
  favorites: number;
  notes: number;
  subscriptions: number;
  reports: number;
  payments: number;
  receipts: number;
  codes: number;
  questions: number;
}

/** A faculty and its levels for "Offrir une année" (hidden ones included, with a warning). */
export interface GrantFaculty {
  id: string;
  name: string;
  hidden: boolean;
  years: { id: string; label: string; hidden: boolean; unlocksAllYears: boolean; coverageEnd: string | null }[];
}

export interface UserDetail {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  emailVerifiedAt: string | null;
  hasPassword: boolean;
  createdAt: string;
  /** Start of the account's free trial (ISO), once one exists: "Essai gratuit utilisé le …". */
  trialUsedAt: string | null;
  lastFaculty: { name: string; slug: string } | null;
  activeSession: { label: string | null; since: string | null } | null;
  staffFaculties: { id: string; name: string; color: string }[];
  subscriptions: SubscriptionGroup[];
  activity: UserActivity;
  proofs: UserProof[];
  codes: UserCode[];
  payments: UserPayment[];
  counts: DeletionCounts;
  /** Guards shown in the menu (the services check them again). */
  isSelf: boolean;
  isLastAdmin: boolean;
  allFaculties: { id: string; name: string; hidden: boolean }[];
  grantFaculties: GrantFaculty[];
  /** Ready-made for the transfer dialog (no email search on this page). */
  transfer: TransferSearchResult;
}
