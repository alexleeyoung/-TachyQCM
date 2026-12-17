// Free trial part 2: what the student screens get (dates as ISO strings for client components).

/** A level a trial may be started on in this faculty. */
export interface TrialOffer {
  facultyYearId: string;
  name: string;
  slug: string;
  unlocksAllYears: boolean;
  /** Another visible faculty opens the same level: "Ton année sera aussi ouverte dans les autres facultés." */
  openElsewhere: boolean;
}

/** The trial period itself, wherever it is (it may be another faculty than the open one). */
export interface TrialPeriodView {
  subscriptionId: string;
  facultyYearId: string;
  /** "3ème année · Alger". */
  levelLabel: string;
  /** "3A Alger": a visited year opened by the trial ("via essai · 3A Alger"). */
  levelShortLabel: string;
  levelName: string;
  levelSlug: string;
  unlocksAllYears: boolean;
  facultyName: string;
  facultySlug: string;
  startsAt: string;
  expiresAt: string;
}

export type TrialView =
  | { kind: "welcome"; days: number; offers: TrialOffer[] }
  /** `paidNext`: a paid period already follows the trial (bought during it): no popup, no "Activer". */
  | ({ kind: "running"; days: number; paidNext: boolean } & TrialPeriodView)
  | ({ kind: "ended"; days: number } & TrialPeriodView);
