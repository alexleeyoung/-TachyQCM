import type { SeedFaculty, YearSlug } from "../seed-data/types";

export const DEMO_EMAIL_DOMAIN = "@tachyqcm.test";
export const DEMO_PASSWORD = "12345678";
export const SEED_BATCH_PREFIX = "Seed – ";
export const SEED_CHECKOUT_PREFIX = "seed_chk_";

/** Demo faculties (dev only). Alger exists after the migration; Constantine stays without years ("Bientôt"). */
export const DEMO_FACULTIES = [
  { slug: "alger", name: "Alger", fullName: "Faculté de médecine d'Alger", code: "ALG", color: "red", sortOrder: 0, isActive: true },
  { slug: "oran", name: "Oran", fullName: "Faculté de médecine d'Oran", code: "ORA", color: "teal", sortOrder: 1, isActive: true },
  { slug: "constantine", name: "Constantine", fullName: "Faculté de médecine de Constantine", code: "CST", color: "violet", sortOrder: 2, isActive: true },
] as const;

/** Test prices of Alger's years (real prices are set from the admin panel). */
export const ALGER_PRICES: Record<YearSlug, number> = {
  "1a": 2500, "2a": 2500, "3a": 3000, "4a": 3000, "5a": 3000, "6a": 3000, residanat: 5000,
};

/** Oran: 3A + Résidanat only, with a launch price ending in 20 days. */
export const ORAN_YEARS: { slug: YearSlug; price: number; promo: number }[] = [
  { slug: "3a", price: 3000, promo: 2000 },
  { slug: "residanat", price: 5000, promo: 3500 },
];
export const ORAN_PROMO_DAYS = 20;

/** Years with full content (exams + questions). */
export const FULL_YEARS: YearSlug[] = ["1a", "3a", "5a", "residanat"];
/** Years with modules and courses only. */
export const EMPTY_YEARS: YearSlug[] = ["2a", "4a", "6a"];

export interface SeedContext {
  now: Date;
  passwordHash: string;
  facultyIds: Record<"alger" | "oran" | "constantine", string>;
  /** Faculty year ids of each faculty with demo content, by level. */
  facultyYearIds: Record<SeedFaculty, Partial<Record<YearSlug, string>>>;
  /** What a student pays now, by faculty and level. */
  prices: Record<SeedFaculty, Partial<Record<YearSlug, number>>>;
}

/** The faculty year of a level, throws when that faculty doesn't have it. */
export function facultyYearId(ctx: SeedContext, year: YearSlug, faculty: SeedFaculty = "alger"): string {
  const id = ctx.facultyYearIds[faculty][year];
  if (!id) throw new Error(`No ${year} year in ${faculty}`);
  return id;
}
