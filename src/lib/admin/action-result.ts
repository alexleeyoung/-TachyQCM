import type { FieldErrors } from "@/lib/auth/validation";

/** What every admin Server Action returns (coding standards: `{ success, data, error }`). */
export type ActionResult<T = undefined> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: FieldErrors };

/** A refusal the admin should read as is (the action returns its message). */
export class AdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminError";
  }
}
