import type { PageWindow } from "@/lib/admin/table-url";

/** A faculty chip of the payments page (hidden faculties keep their old receipts). */
export interface PaymentFaculty {
  id: string;
  slug: string;
  name: string;
  color: string;
  isActive: boolean;
  /** Receipts waiting for a review. */
  pending: number;
}

/** A reviewed receipt in the history table. */
export interface ProofHistoryRow {
  id: string;
  createdAt: string;
  reviewedAt: string;
  studentName: string | null;
  studentEmail: string | null;
  facultyName: string;
  facultyColor: string;
  facultyHidden: boolean;
  /** "3A", "Résidanat" */
  level: string;
  amountDzd: number;
  method: "RECEIPT";
  status: "APPROVED" | "REJECTED";
  reviewerName: string | null;
}

export interface ProofHistoryResult {
  rows: ProofHistoryRow[];
  total: number;
  window: PageWindow;
  /** Filter options: every level, and the admins who reviewed at least one receipt. */
  levels: { id: string; label: string }[];
  reviewers: { id: string; label: string }[];
}

/** Everything the detail sheet shows about one receipt. */
export interface ProofDetail {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  studentName: string | null;
  studentEmail: string | null;
  /** "3A · Oran" */
  yearName: string;
  facultyHidden: boolean;
  amountDzd: number;
  reference: string | null;
  paidOn: string | null;
  note: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
  rejectionReason: string | null;
  /** Presigned (5 min); null when purged or storage isn't configured. */
  imageUrl: string | null;
  imagePurgedAt: string | null;
  /** The period the approval created. */
  subscription: { startsAt: string; expiresAt: string } | null;
}

export interface RevenueLine {
  amount: number;
  count: number;
}

/** Approved receipts of one month next to the month before (Algiers time, by approval date). */
export interface RevenueSummary {
  month: string;
  current: RevenueLine;
  previous: RevenueLine;
  /** Every faculty with receipts in either month, biggest first. */
  faculties: (RevenueLine & { id: string; name: string; color: string; isActive: boolean; previousAmount: number })[];
  /** Per level, only when one faculty is selected. */
  levels: (RevenueLine & { id: string; label: string; previousAmount: number })[] | null;
}
