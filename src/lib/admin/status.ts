export type StatusTone = "green" | "orange" | "red" | "grey" | "blue";

/** Statuses shown by the admin screens, with one label and color each (roadmap → StatusBadge). */
export const STATUS_META = {
  published: { label: "Publié", tone: "green" },
  draft: { label: "Brouillon", tone: "orange" },
  // A draft sent back to its author with a comment (review, admin part 7)
  sentBack: { label: "Renvoyé", tone: "red" },
  // A sub admin's draft sent to the review queue (redaction part 2)
  inReview: { label: "En relecture", tone: "blue" },
  deleted: { label: "Supprimé", tone: "grey" },
  open: { label: "Ouvert", tone: "red" },
  fixed: { label: "Corrigé", tone: "green" },
  rejected: { label: "Rejeté", tone: "grey" },
  active: { label: "Actif", tone: "green" },
  expired: { label: "Expiré", tone: "grey" },
  yearActive: { label: "Active", tone: "green" },
  yearHidden: { label: "Masquée", tone: "grey" },
  // Approval codes and their batches (admin part 9)
  codeAvailable: { label: "Disponible", tone: "green" },
  codeUsed: { label: "Utilisé", tone: "grey" },
  codeExpired: { label: "Expiré", tone: "orange" },
  codeRevoked: { label: "Révoqué", tone: "red" },
  batchRunning: { label: "En cours", tone: "green" },
  batchExhausted: { label: "Épuisé", tone: "grey" },
  batchExpired: { label: "Expiré", tone: "orange" },
  // Payment receipts (admin part 10)
  proofPending: { label: "En attente", tone: "orange" },
  proofApproved: { label: "Approuvé", tone: "green" },
  proofRejected: { label: "Refusé", tone: "red" },
  // Users and their subscription periods (admin part 11)
  userSubscribed: { label: "Abonné", tone: "green" },
  // Free trial (free-trial part 3): never counted as a subscriber
  userTrial: { label: "En essai", tone: "blue" },
  userTrialEnded: { label: "Essai terminé", tone: "grey" },
  userExpired: { label: "Expiré", tone: "orange" },
  userNever: { label: "Jamais abonné", tone: "grey" },
  periodActive: { label: "Active", tone: "green" },
  periodUpcoming: { label: "À venir", tone: "orange" },
  periodEnded: { label: "Terminée", tone: "grey" },
} as const satisfies Record<string, { label: string; tone: StatusTone }>;

export type AdminStatus = keyof typeof STATUS_META;
