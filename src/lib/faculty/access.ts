// Which years of ONE faculty a user can open (decision F3 + visits, cross-faculty part 1).
// Pure: the database part is in src/server/access.ts.

export type AccessRole = "ADMIN" | "SUB_ADMIN" | "USER";

export interface AccessYear {
  /** FacultyYear id. */
  id: string;
  facultyId: string;
  /** Level (StudyYear id): the same level in two faculties shares it. */
  studyYearId: string;
  isActive: boolean;
  unlocksAllYears: boolean;
}

export interface AccessInput {
  role: AccessRole;
  facultyId: string;
  /** Whether `facultyId` is visible: a hidden faculty gets no visits (V3). */
  facultyActive: boolean;
  /** Faculties a sub admin is assigned to (ignored for other roles). */
  staffFacultyIds: string[];
  /** Faculty years of the user's subscriptions covering now, in EVERY faculty. */
  subscribedYears: AccessYear[];
  /** Every faculty year of `facultyId`. */
  facultyYears: AccessYear[];
}

/** Why a year is open, strongest first. */
export type AccessVia = "staff" | "direct" | "residanat" | "visit";

export interface FacultyYearAccess {
  id: string;
  via: AccessVia;
  /** Subscribed faculty years (other faculties) giving the visit; empty unless `via` is "visit". */
  fromFacultyYearIds: string[];
}

const STRENGTH: Record<AccessVia, number> = { staff: 0, direct: 1, residanat: 2, visit: 3 };

/**
 * - Admins open every active year of the faculty; sub admins the same in their assigned faculties.
 * - A student opens the years they subscribed to here, even when hidden.
 * - A Résidanat subscription in THIS faculty opens all its active years (its bonus never crosses faculties).
 * - Visit: a running subscription to a level in another faculty opens the same level here,
 *   when this faculty and this year are visible (V1–V3).
 * When a year is open in several ways, the strongest reason wins.
 */
export function facultyAccess(input: AccessInput): FacultyYearAccess[] {
  const own = input.facultyYears.filter((y) => y.facultyId === input.facultyId);
  const here = input.subscribedYears.filter((y) => y.facultyId === input.facultyId);
  const elsewhere = input.subscribedYears.filter((y) => y.facultyId !== input.facultyId);
  const found = new Map<string, FacultyYearAccess>();

  const add = (id: string, via: AccessVia, from: string[] = []) => {
    const current = found.get(id);
    if (!current || STRENGTH[via] < STRENGTH[current.via]) found.set(id, { id, via, fromFacultyYearIds: from });
  };

  const staffHere =
    input.role === "ADMIN" || (input.role === "SUB_ADMIN" && input.staffFacultyIds.includes(input.facultyId));
  if (staffHere) own.filter((y) => y.isActive).forEach((y) => add(y.id, "staff"));
  here.forEach((y) => add(y.id, "direct"));
  if (here.some((y) => y.unlocksAllYears)) own.filter((y) => y.isActive).forEach((y) => add(y.id, "residanat"));

  if (input.facultyActive) {
    for (const y of own) {
      if (!y.isActive) continue;
      const from = [...new Set(elsewhere.filter((s) => s.studyYearId === y.studyYearId).map((s) => s.id))];
      if (from.length > 0) add(y.id, "visit", from);
    }
  }
  return [...found.values()];
}

export function accessibleFacultyYearIds(input: AccessInput): string[] {
  return facultyAccess(input).map((a) => a.id);
}

/**
 * A student's home faculty ("faculté principale", cross-faculty part 2): the faculty of their
 * first subscription ever (earliest creation, any source, running or not). Null without one.
 * Computed, never stored; every other faculty they open is a visit.
 */
export function homeFacultyOf(subscriptions: { facultyId: string; createdAt: Date }[]): string | null {
  let first: { facultyId: string; createdAt: Date } | null = null;
  for (const s of subscriptions) {
    if (!first || s.createdAt.getTime() < first.createdAt.getTime()) first = s;
  }
  return first?.facultyId ?? null;
}

/** Whether this faculty year is open only through a visit (no subscription or staff role here). */
export function isVisitOnly(access: FacultyYearAccess[], facultyYearId: string): boolean {
  return access.find((a) => a.id === facultyYearId)?.via === "visit";
}
