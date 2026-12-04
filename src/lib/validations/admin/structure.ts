import { z } from "zod";

import { promoEndFromDay } from "@/lib/faculty/price";

const id = z.string().trim().min(1).max(40);
const name = z
  .string()
  .trim()
  .min(2, "Au moins 2 caractères.")
  .max(60, "60 caractères maximum.")
  .transform((s) => s.replace(/\s+/g, " "));

export const moveSchema = z.object({ id, direction: z.enum(["up", "down"]) });

// ------------------------------------------------------------
// Levels (global; no create / delete: the 7 levels are fixed)
// ------------------------------------------------------------

export const levelFieldsSchema = z.object({
  name,
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lettres minuscules, chiffres et tirets.")
    .max(20, "20 caractères maximum."),
});
export type LevelFields = z.infer<typeof levelFieldsSchema>;

/** `expected`: the values the form loaded, refused if someone changed them meanwhile. */
export const updateLevelSchema = z.object({ id, values: levelFieldsSchema, expected: levelFieldsSchema });

// ------------------------------------------------------------
// Faculty years: a level opened in one faculty (price, launch price, visibility)
// ------------------------------------------------------------

const price = z.coerce
  .number({ error: "Prix invalide." })
  .int("Prix en dinars entiers.")
  .min(0, "Le prix ne peut pas être négatif.")
  .max(1_000_000, "1 000 000 DA maximum.");

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Form values: the regular price, visibility and the "Prix de lancement" switch with its
 * price and last day. Output: `promoPriceDzd` / `promoEndsAt` both set or both null.
 * The launch price must be below the price and end in the future (checked at parse time;
 * the `faculty_years_promo_check` constraint is the safety net).
 */
export const facultyYearFieldsSchema = z
  .object({
    priceDzd: price,
    isActive: z.boolean(),
    launch: z.boolean(),
    promoPriceDzd: z.union([z.string(), z.number()]).optional(),
    promoEndDay: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.launch) return;
    const promo = Number(v.promoPriceDzd);
    if (v.promoPriceDzd === undefined || v.promoPriceDzd === "" || !Number.isInteger(promo) || promo < 0) {
      ctx.addIssue({ code: "custom", path: ["promoPriceDzd"], message: "Indique le prix de lancement." });
    } else if (promo >= v.priceDzd) {
      ctx.addIssue({ code: "custom", path: ["promoPriceDzd"], message: "Le prix de lancement doit être inférieur au prix." });
    }
    if (!v.promoEndDay || !DAY.test(v.promoEndDay) || Number.isNaN(promoEndFromDay(v.promoEndDay).getTime())) {
      ctx.addIssue({ code: "custom", path: ["promoEndDay"], message: "Choisis la date de fin." });
    } else if (promoEndFromDay(v.promoEndDay).getTime() <= Date.now()) {
      ctx.addIssue({ code: "custom", path: ["promoEndDay"], message: "La date de fin doit être dans le futur." });
    }
  })
  .transform((v) => ({
    priceDzd: v.priceDzd,
    isActive: v.isActive,
    promoPriceDzd: v.launch ? Number(v.promoPriceDzd) : null,
    promoEndsAt: v.launch && v.promoEndDay ? promoEndFromDay(v.promoEndDay) : null,
  }));
export type FacultyYearFields = z.output<typeof facultyYearFieldsSchema>;

/** The values an edit form loaded (dates as ISO strings). */
export const facultyYearExpectedSchema = z.object({
  priceDzd: z.number().int(),
  isActive: z.boolean(),
  promoPriceDzd: z.number().int().nullable(),
  promoEndsAt: z.iso
    .datetime()
    .nullable()
    .transform((s) => (s === null ? null : new Date(s))),
});

// The faculty slug travels next to these inputs (see `facultyAction`)
export const openFacultyYearSchema = z.object({ studyYearId: id, values: facultyYearFieldsSchema });
export const updateFacultyYearSchema = z.object({ id, values: facultyYearFieldsSchema, expected: facultyYearExpectedSchema });
export const setFacultyYearActiveSchema = z.object({ id, isActive: z.boolean() });
export const facultyYearIdSchema = z.object({ id });
