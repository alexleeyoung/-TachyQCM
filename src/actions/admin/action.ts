import "server-only";

import type { z } from "zod";

import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { AdminError, type ActionResult } from "@/lib/admin/action-result";
import type { Permission } from "@/lib/permissions";
import { requirePermission, type SessionUser } from "@/server/auth";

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
