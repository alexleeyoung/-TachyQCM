// Comments part 6 §5: profile reports and the staff's decisions on a profile. Pure.

export const PROFILE_REPORT_REASONS = ["PHOTO", "NAME", "BIO", "OTHER"] as const;
export type ProfileReportReason = (typeof PROFILE_REPORT_REASONS)[number];

export const PROFILE_REASON_LABELS: Record<ProfileReportReason, string> = {
  PHOTO: "Photo inappropriée",
  NAME: "Nom inapproprié",
  BIO: "Bio inappropriée",
  OTHER: "Autre",
};

export function profileReasonLabel(value: string): string {
  return (PROFILE_REASON_LABELS as Record<string, string>)[value] ?? PROFILE_REASON_LABELS.OTHER;
}

export const PROFILE_MODERATIONS = ["photo", "name", "bio", "keep"] as const;
export type ProfileModeration = (typeof PROFILE_MODERATIONS)[number];

export const PROFILE_MODERATION_LABELS: Record<ProfileModeration, string> = {
  photo: "Retirer la photo",
  name: "Réinitialiser le nom",
  bio: "Effacer la bio",
  keep: "Garder le profil",
};

export const PROFILE_MODERATION_DONE: Record<ProfileModeration, string> = {
  photo: "Photo retirée",
  name: "Nom réinitialisé",
  bio: "Bio effacée",
  keep: "Profil gardé",
};

/** Main reason of a profile's open reports: most reports, the order above on a tie. */
export function mainProfileReason(reasons: Partial<Record<ProfileReportReason, number>>): ProfileReportReason | null {
  let best: ProfileReportReason | null = null;
  for (const reason of PROFILE_REPORT_REASONS) {
    const n = reasons[reason] ?? 0;
    if (n > 0 && (best === null || n > (reasons[best] ?? 0))) best = reason;
  }
  return best;
}
