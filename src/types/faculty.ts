// Faculty shapes sent to client components (dates as ISO strings).

/** What every faculty UI needs: identity only. */
export interface FacultyRef {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  /** 3 uppercase letters: monogram and code prefix. */
  code: string;
  /** Palette key ("red", "teal"…): real colors live in globals.css. */
  color: string;
  /** Regional emblem in the public R2 bucket; null = monogram. */
  emblemKey: string | null;
}

export interface PickerLevel {
  slug: string;
  name: string;
  unlocksAllYears: boolean;
}

/** One card of the faculty picker. */
export interface PickerFaculty extends FacultyRef {
  /** Open levels, in order. Empty = "Bientôt". */
  levels: PickerLevel[];
  exams: number;
  questions: number;
}

export interface LandingModule {
  id: string;
  name: string;
  exams: number;
  fromYear: number | null;
  toYear: number | null;
}

export interface LandingLevel {
  id: string;
  slug: string;
  name: string;
  unlocksAllYears: boolean;
  /** What the student pays now (launch price while it applies). */
  price: number;
  regularPrice: number;
  promoEndsAt: string | null;
  modules: LandingModule[];
}

export interface FacultyLanding {
  levels: LandingLevel[];
  totals: { modules: number; exams: number; questions: number; latestExamYear: number | null };
}
