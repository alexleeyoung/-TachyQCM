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
}

/** A faculty year on sale: `id` is the FacultyYear id. */
export interface YearOffer {
  id: string;
  slug: string;
  name: string;
  priceDzd: number;
  unlocksAllYears: boolean;
  /** Coverage end when the year is active, else null. */
  coverageEnd: string | null;
  pendingProof: boolean;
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
