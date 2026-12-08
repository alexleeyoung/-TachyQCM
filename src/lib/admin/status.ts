export type StatusTone = "green" | "orange" | "red" | "grey";

/** Statuses shown by the admin screens, with one label and color each (roadmap → StatusBadge). */
export const STATUS_META = {
  published: { label: "Publié", tone: "green" },
  draft: { label: "Brouillon", tone: "orange" },
  // A draft sent back to its author with a comment (review, admin part 7)
  sentBack: { label: "Renvoyé", tone: "red" },
  deleted: { label: "Supprimé", tone: "grey" },
  open: { label: "Ouvert", tone: "red" },
  fixed: { label: "Corrigé", tone: "green" },
  rejected: { label: "Rejeté", tone: "grey" },
  active: { label: "Actif", tone: "green" },
  expired: { label: "Expiré", tone: "grey" },
  yearActive: { label: "Active", tone: "green" },
  yearHidden: { label: "Masquée", tone: "grey" },
} as const satisfies Record<string, { label: string; tone: StatusTone }>;

export type AdminStatus = keyof typeof STATUS_META;
