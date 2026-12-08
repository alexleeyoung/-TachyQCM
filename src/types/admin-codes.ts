import type { BatchRow, CodeStatus } from "@/lib/admin/codes";

/** A level of the faculty, in the generate sheet and the "Niveau" filter. */
export interface CodeYearOption {
  id: string;
  /** "3A", "Résidanat" */
  short: string;
  /** "3ème année" */
  name: string;
  isActive: boolean;
  unlocksAllYears: boolean;
}

export interface CodesOverview {
  batches: BatchRow[];
  years: CodeYearOption[];
  /** Every label of the faculty (uniqueness hint in the sheet). */
  labels: string[];
}

export interface BatchCode {
  id: string;
  code: string;
  status: CodeStatus;
  /** "3A · Oran" */
  yearLabel: string;
  /** "3ème année" (print cards) */
  yearName: string;
  /** ISO */
  validUntil: string;
  usedAt: string | null;
  /** null with `usedAt` set: the account was deleted. */
  usedBy: { id: string; email: string; name: string | null } | null;
}

export interface BatchDetail {
  label: string | null;
  codes: BatchCode[];
  /** "3A · Oran" (several for old unlabelled codes) */
  yearLabels: string[];
  createdAt: string;
  creator: string | null;
  counts: Record<CodeStatus, number>;
  /** ISO: the latest deadline. */
  validUntil: string;
}

export interface CodeLookup {
  code: string;
  format: "new" | "old";
  faculty: { slug: string; name: string };
  /** "3A · Oran" */
  yearLabel: string;
  batchLabel: string | null;
  status: CodeStatus;
  validUntil: string;
  createdAt: string;
  usedAt: string | null;
  usedBy: { id: string; email: string; name: string | null } | null;
  subscription: { startsAt: string; expiresAt: string } | null;
}

export type CodeSearchResult = { found: true; lookup: CodeLookup } | { found: false; reason: "format" | "unknown"; facultyName: string | null };

export interface GeneratedBatch {
  label: string;
  count: number;
}
