import { z } from "zod";

import { COURSE_NAME_MAX, COURSE_NAME_MIN, PASTE_MAX, cleanName } from "@/lib/admin/courses";

const id = z.string().trim().min(1).max(40);

function nameSchema(max: number) {
  return z
    .string()
    .transform(cleanName)
    .pipe(z.string().min(COURSE_NAME_MIN, "Au moins 2 caractères.").max(max, `${max} caractères maximum.`));
}

export const moduleName = nameSchema(60);
export const courseName = nameSchema(COURSE_NAME_MAX);

export const createModuleSchema = z.object({ facultyYearId: id, name: moduleName });

/** `expectedName`: the name the admin saw, refused if someone renamed it meanwhile. */
export const renameSchema = z.object({ id, name: moduleName, expectedName: z.string() });
export const renameCourseSchema = z.object({ id, name: courseName, expectedName: z.string() });

export const idSchema = z.object({ id });

export const createCoursesSchema = z.object({
  moduleId: id,
  names: z.array(courseName).min(1, "Aucun cours à créer.").max(PASTE_MAX, `${PASTE_MAX} cours maximum à la fois.`),
});

export const mergeCoursesSchema = z
  .object({ sourceId: id, targetId: id })
  .refine((v) => v.sourceId !== v.targetId, { message: "Choisis un autre cours.", path: ["targetId"] });

export const moveCourseToModuleSchema = z.object({ id, moduleId: id });
