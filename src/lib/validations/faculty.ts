import { z } from "zod";

import { isValidFacultySlug } from "@/lib/faculty/slug";

export const facultySlugSchema = z.string().refine(isValidFacultySlug, { error: "Faculté inconnue." });

/** "Me prévenir" form. `website` is a honeypot: people never see it, bots fill it. */
export const facultyInterestSchema = z.object({
  faculty: facultySlugSchema,
  email: z
    .string({ error: "L'email est requis." })
    .trim()
    .toLowerCase()
    .max(254, { error: "Adresse email trop longue." })
    .pipe(z.email({ error: "Adresse email invalide." })),
  website: z.string().max(0).optional(),
});

export type FacultyInterestInput = z.infer<typeof facultyInterestSchema>;
