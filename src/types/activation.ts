// Payment success: what the success popup receives. Never another person's id or email.

export type ActivationKind = "SUBSCRIPTION_ACTIVATED" | "SUBSCRIPTION_GIFTED" | "SUBSCRIPTION_TRANSFERRED";
export type ActivationSource = "CODE" | "PAYMENT" | "RECEIPT" | "ADMIN_GRANT";

export interface ActivationView {
  /** Notification id (what "seen" is stored on). */
  id: string;
  kind: ActivationKind;
  source: ActivationSource;
  levelName: string;
  levelSlug: string;
  facultyName: string;
  facultySlug: string;
  /** Palette key of the faculty ("red", "teal", …). */
  facultyColor: string;
  /** Résidanat: also opens the 6 years of its faculty. */
  unlocksAllYears: boolean;
  /** ISO */
  startsAt: string;
  /** ISO */
  expiresAt: string;
  /** The period starts at the end of a running one (renewal). */
  renewal: boolean;
  /** Other visible faculties where the same level opens by visit. */
  visitFaculties: number;
  /** Formatted code (source CODE). */
  code: string | null;
  /** Origin faculty name (transfer). */
  fromFaculty: string | null;
}

export interface PendingActivations {
  /** Newest first, at most POPUP_MAX. */
  items: ActivationView[];
  total: number;
}
