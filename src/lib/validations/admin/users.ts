import { z } from "zod";

import { validDay } from "@/lib/admin/question-bank";
import { ASSIGNABLE_ROLES } from "@/lib/admin/users";

const id = z.string().trim().min(1).max(40);

const reason = z
  .string()
  .trim()
  .min(3, "Explique en quelques mots (3 caractères minimum).")
  .max(300, "300 caractères maximum.")
  .transform((s) => s.replace(/\s+/g, " "));

const day = z.string().refine((d) => validDay(d) !== null, "Choisis une date.");

export const userIdSchema = z.object({ userId: id });

export const GRANT_DURATIONS = ["year", "month", "until"] as const;
export type GrantDuration = (typeof GRANT_DURATIONS)[number];

/** "Offrir une année": a faculty year, a length (1 year, 1 month or a last day) and a reason. */
export const grantSubscriptionSchema = z
  .object({
    userId: id,
    facultyYearId: z.string().trim().min(1, "Choisis un niveau.").max(40),
    duration: z.enum(GRANT_DURATIONS),
    until: day.optional(),
    reason,
  })
  .refine((v) => v.duration !== "until" || v.until !== undefined, { path: ["until"], message: "Choisis le dernier jour." });

/** "Terminer" / "Raccourcir": now, or a new last day (Algiers time, included). */
export const endSubscriptionSchema = z
  .object({
    subscriptionId: id,
    when: z.enum(["now", "day"]),
    day: day.optional(),
    reason,
    expectedExpiresAt: z.iso.datetime(),
  })
  .refine((v) => v.when !== "day" || v.day !== undefined, { path: ["day"], message: "Choisis le dernier jour." });

export const setRoleSchema = z
  .object({
    userId: id,
    role: z.enum(ASSIGNABLE_ROLES),
    expectedRole: z.enum(["ADMIN", "SUB_ADMIN", "USER"]),
    facultyIds: z.array(id).max(50).default([]),
  })
  .refine((v) => v.role !== "SUB_ADMIN" || v.facultyIds.length > 0, {
    path: ["facultyIds"],
    message: "Choisis au moins une faculté.",
  });

export const staffFacultySchema = z.object({ userId: id, facultyId: id });

export const deleteUserSchema = z.object({ userId: id, email: z.string().trim().min(3).max(200) });
