// Which years of ONE faculty a user can open (decision F3). Pure: the database
// part is in src/server/access.ts.

export type AccessRole = "ADMIN" | "SUB_ADMIN" | "USER";

export interface AccessYear {
  /** FacultyYear id. */
  id: string;
  facultyId: string;
  isActive: boolean;
  unlocksAllYears: boolean;
}

export interface AccessInput {
  role: AccessRole;
  facultyId: string;
  /** Faculties a sub admin is assigned to (ignored for other roles). */
  staffFacultyIds: string[];
  /** Faculty years of the user's subscriptions covering now (any faculty). */
  subscribedYears: AccessYear[];
  /** Every faculty year of `facultyId`. */
  facultyYears: AccessYear[];
}

/**
 * - Admins open every active year of the faculty; sub admins the same in their assigned faculties.
 * - A student opens the years they subscribed to, even when hidden.
 * - A Résidanat subscription in THIS faculty opens all its active years; one in another faculty opens nothing here.
 */
export function accessibleFacultyYearIds(input: AccessInput): string[] {
  const own = input.facultyYears.filter((y) => y.facultyId === input.facultyId);
  const active = own.filter((y) => y.isActive).map((y) => y.id);
  const subscribed = input.subscribedYears.filter((y) => y.facultyId === input.facultyId);
  const direct = subscribed.map((y) => y.id);

  const staffHere =
    input.role === "ADMIN" || (input.role === "SUB_ADMIN" && input.staffFacultyIds.includes(input.facultyId));
  const residanat = subscribed.some((y) => y.unlocksAllYears);
  return [...new Set(staffHere || residanat ? [...active, ...direct] : direct)];
}
