/** A subscription the admin can transfer (I5): running or starting later (a renewal). */
export interface TransferableSubscription {
  id: string;
  /** "3A · Alger". */
  label: string;
  facultyId: string;
  /** ISO dates. */
  startsAt: string;
  expiresAt: string;
  upcoming: boolean;
}

export interface TransferStudent {
  id: string;
  email: string;
  name: string | null;
  subscriptions: TransferableSubscription[];
}

export interface TransferFacultyOption {
  id: string;
  name: string;
}

export interface TransferSearchResult {
  student: TransferStudent | null;
  faculties: TransferFacultyOption[];
}

/** What the confirmation shows, and what the transfer must still find (concurrency). */
export interface TransferPreview {
  daysKept: number;
  /** "3A · Alger". */
  fromLabel: string;
  /** "3A · Oran". */
  toLabel: string;
  /** ISO expiry of the new period. */
  newExpiresAt: string;
  /** The old row's expiry the preview was computed from. */
  expectedExpiresAt: string;
}
