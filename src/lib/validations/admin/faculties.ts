import { z } from "zod";

import { FACULTY_COLORS, isValidFacultyCode, slugProblem } from "@/lib/admin/faculties";

const id = z.string().trim().min(1).max(40);
const spaces = (s: string) => s.replace(/\s+/g, " ");

const name = z.string().trim().min(2, "Au moins 2 caractères.").max(40, "40 caractères maximum.").transform(spaces);

export const facultySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((slug, ctx) => {
    const problem = slugProblem(slug);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The identity fields of the create / edit form. */
export const facultyFieldsSchema = z.object({
  name,
  slug: facultySlugSchema,
  fullName: z.string().trim().min(5, "Au moins 5 caractères.").max(120, "120 caractères maximum.").transform(spaces),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .refine(isValidFacultyCode, "3 lettres majuscules (ex. ORA)."),
  color: z.enum(FACULTY_COLORS, { error: "Choisis une couleur." }),
});
export type FacultyFields = z.output<typeof facultyFieldsSchema>;

/** Edit: the fields and the visibility, plus the values the form loaded (`expected`). */
export const facultyEditSchema = facultyFieldsSchema.extend({ isActive: z.boolean() });
export type FacultyEdit = z.output<typeof facultyEditSchema>;

/** What the form loaded: compared as stored, never re-validated (a slug can't become invalid). */
const expectedSchema = z.object({
  name: z.string(),
  slug: z.string(),
  fullName: z.string(),
  code: z.string(),
  color: z.string(),
  isActive: z.boolean(),
});

export const createFacultySchema = facultyFieldsSchema;
export const updateFacultySchema = z.object({ id, values: facultyEditSchema, expected: expectedSchema });
export const facultyIdSchema = z.object({ id });
export const setFacultyActiveSchema = z.object({ id, isActive: z.boolean() });
export const moveFacultySchema = z.object({ id, direction: z.enum(["up", "down"]) });

/** Live "déjà pris" checks while typing (excludeId: the faculty being edited). */
export const facultyAvailabilitySchema = z.object({
  excludeId: id.nullable(),
  name: z.string().trim().max(60),
  slug: z.string().trim().toLowerCase().max(60),
  code: z.string().trim().toUpperCase().max(3),
});

// Team (E1): add a sub admin by email, remove one by id
export const staffEmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Adresse email invalide." }));
export const assignStaffSchema = z.object({ id, email: staffEmailSchema });
export const unassignStaffSchema = z.object({ id, userId: id });

export const notifyInterestsSchema =z.object({ id, expectedPending: z.number().int().min(0) });

// Copy structure: the faculty of the URL is the target, the source and levels come from the dialog
export const copyStructureSchema = z.object({
  sourceFacultyId: id,
  studyYearIds: z.array(id).min(1, "Choisis au moins un niveau.").max(20),
});
