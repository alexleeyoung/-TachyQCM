import "server-only";

import type { z } from "zod";

import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { AdminError, type ActionResult } from "@/lib/admin/action-result";
import type { Permission } from "@/lib/permissions";
import { getStaffFacultyIds, requirePermission, type SessionUser } from "@/server/auth";
import { findAdminFaculty } from "@/server/admin/resolve-faculty";
import type { FacultySummary } from "@/server/faculties";
import { assertStaffFaculty } from "@/server/staff-faculties";

const GENERIC_ERROR = "L'opération a échoué. Réessaie.";

/**
 * Every admin Server Action goes through this: permission check (refused users are
 * redirected), Zod validation, errors caught and turned into a French message.
 * Services throw `AdminError` for refusals the admin must read ("Utilisée par 6 examens").
 */
export function adminAction<S extends z.ZodType, T>(
  permission: Permission,
  schema: S,
  handler: (input: z.output<S>, user: SessionUser) => Promise<T>,
): (input: z.input<S>) => Promise<ActionResult<T>> {
  return async (input) => {
    const user = await requirePermission(permission);
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: FieldErrors = fieldErrorsOf(parsed.error);
      return { success: false, error: "Vérifie les champs du formulaire.", fieldErrors };
    }
    try {
      return { success: true, data: await handler(parsed.data, user) };
    } catch (error) {
      if (error instanceof AdminError) return { success: false, error: error.message };
      console.error(`[admin] ${permission} action failed`, error);
      return { success: false, error: GENERIC_ERROR };
    }
  };
}

/**
 * An action inside a faculty (`/admin/<slug>/…`): the client sends the URL's slug next to
 * its input, the server resolves it (hidden faculties included) and hands it to the
 * handler. The services then refuse any id outside that faculty.
 */
export function facultyAction<S extends z.ZodType, T>(
  permission: Permission,
  schema: S,
  handler: (input: z.output<S>, user: SessionUser, faculty: FacultySummary) => Promise<T>,
): (input: z.input<S> & { faculty: string }) => Promise<ActionResult<T>> {
  return (input) => {
    // Object schemas drop unknown keys, so the slug is read before parsing (findAdminFaculty resolves it)
    const slug = typeof input?.faculty === "string" ? input.faculty : "";
    const run = adminAction(permission, schema, async (parsed, user) => {
      const faculty = await findAdminFaculty(slug);
      // Sub admins only in their assigned faculties (F4), checked again on every call (E4)
      await assertStaffFaculty(user, faculty.id, (u) => getStaffFacultyIds(u.id, u.role));
      return handler(parsed, user, faculty);
    });
    return run(input);
  };
}
