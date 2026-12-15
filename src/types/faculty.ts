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

/** How a student opens a level of a faculty (cross-faculty part 2; staff never get these). */
export type VisitVia = "direct" | "residanat" | "visit";

export interface VisitLevel {
  /** FacultyYear id in this faculty. */
  facultyYearId: string;
  /** Level slug ("3a") and name ("3ème année"). */
  slug: string;
  name: string;
  /** "3A", "Résidanat". */
  levelShort: string;
  via: VisitVia;
  /** Visits only: the subscription opening it, "3A · Alger", its faculty and level slugs. */
  fromLabel: string | null;
  fromFacultySlug: string | null;
  fromFacultyName: string | null;
  fromLevelSlug: string | null;
  /** Latest expiry of the subscription giving the access, renewals included (ISO). */
  expiresAt: string;
}

/** A visible faculty the student can open, with how (`getVisitableFaculties`). */
export interface VisitableFaculty {
  faculty: FacultyRef;
  /** Open levels, in level order. */
  levels: VisitLevel[];
  /** Has a running direct subscription there. */
  isHome: boolean;
  /** Faculty of the student's first subscription ever ("faculté principale"). */
  isPrincipal: boolean;
}

/** The picker's per-user block. */
export interface PickerPersonal {
  continueSlug: string | null;
  /** Faculties with a running direct subscription ("Abonné"). */
  subscribedIds: string[];
  /** Faculties opened only by a visit, by id: "Accès 3A". */
  visitBadges: Record<string, string>;
  email: string | null;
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
