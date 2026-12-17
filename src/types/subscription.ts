import type { CoverageStatus } from "@/lib/subscriptions/renewal";

// Dates are ISO strings so the same shapes go to client components.

export interface SubscriptionYearRow {
  facultyYearId: string;
  slug: string;
  yearName: string;
  unlocksAllYears: boolean;
  status: CoverageStatus;
  /** The period covering today (or the last one when expired). */
  periodStart: string;
  periodEnd: string;
  /** Latest expiry for this year, renewals included. */
  coverageEnd: string;
  /** A renewal already extends the current period. */
  renewed: boolean;
  daysLeft: number;
  sourceLabel: string;
  /** The current (or last) period is the free trial (part 2): countdown, "Activer", "Essai terminé". */
  trial: boolean;
}

/** A faculty year on sale: `id` is the FacultyYear id. */
export interface YearOffer {
  id: string;
  slug: string;
  name: string;
  /** What the student pays now (the launch price while it runs): the drawer and the receipt use it. */
  priceDzd: number;
  /** The usual price; higher than `priceDzd` only during a launch price. */
  regularPriceDzd: number;
  /** "jusqu'au 31 janvier" / "plus que 3 jours" during a launch price, else null. */
  launchLabel: string | null;
  unlocksAllYears: boolean;
  /** Coverage end when the year is active, else null. */
  coverageEnd: string | null;
  pendingProof: boolean;
  /** The year runs on the free trial with nothing after it: "Acheter" + "commencera à la fin de ton essai" (T7). */
  duringTrial: boolean;
  /**
   * Cross-faculty part 2 (V5): the same level bought in another faculty already opens it here:
   * the source faculty ("Alger"), its slug ("Gérer") and level slug. Null otherwise.
   */
  includedBy: { facultyName: string; facultySlug: string; levelSlug: string } | null;
}

export type ProofStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface ProofRequest {
  id: string;
  facultyYearId: string;
  yearName: string;
  amountDzd: number;
  status: ProofStatus;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface SubscriptionPageData {
  emailVerified: boolean;
  receiptUploadAvailable: boolean;
  residanatActive: boolean;
  subscriptions: SubscriptionYearRow[];
  years: YearOffer[];
  proofs: ProofRequest[];
}

/** Admin review queue row. */
export interface PendingProof {
  id: string;
  studentName: string | null;
  studentEmail: string | null;
  yearName: string;
  /** The faculty was hidden after the upload ("Masquée"). */
  facultyHidden: boolean;
  amountDzd: number;
  currentPriceDzd: number;
  reference: string | null;
  paidOn: string | null;
  note: string | null;
  createdAt: string;
  hasImage: boolean;
  /** Other receipts with the same image or the same reference. */
  duplicates: { id: string; status: string; studentEmail: string | null; createdAt: string }[];
}

/** A faculty where the student also has an active year ("Tes autres facultés"). */
export interface OtherFaculty {
  id: string;
  slug: string;
  name: string;
  code: string;
  color: string;
  emblemKey: string | null;
  /** Opened only by visits (no subscription there): marked "en visite". */
  visiting: boolean;
  /** Active years there, in level order, with the latest expiry of each (a visit: its source's). */
  years: { name: string; expiresAt: string }[];
}
