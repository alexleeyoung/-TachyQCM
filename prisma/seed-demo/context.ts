import type { YearSlug } from "../seed-data/types";

export const DEMO_EMAIL_DOMAIN = "@tachyqcm.test";
export const DEMO_PASSWORD = "12345678";
export const SEED_BATCH_PREFIX = "Seed – ";
export const SEED_CHECKOUT_PREFIX = "seed_chk_";

/** Years with full content (exams + questions). */
export const FULL_YEARS: YearSlug[] = ["1a", "3a", "5a", "residanat"];
/** Years with modules and courses only. */
export const EMPTY_YEARS: YearSlug[] = ["2a", "4a", "6a"];

export interface SeedContext {
  now: Date;
  passwordHash: string;
  yearIds: Record<YearSlug, string>;
  prices: Record<YearSlug, number>;
  sourceIds: Map<string, string>;
}
