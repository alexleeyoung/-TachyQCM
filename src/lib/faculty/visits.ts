// What a student can open in every faculty, and how (cross-faculty part 2). Pure: the
// database part is `getVisitableFaculties` in src/server/faculties.ts. The access rule itself
// is `facultyAccess` (part 1): nothing here decides access, it only labels and groups.

import { facultyAccess, type AccessYear } from "@/lib/faculty/access";
import { levelShort } from "@/lib/faculty/labels";
import type { ShellSubscription } from "@/types/dashboard";
import type { FacultyRef, VisitableFaculty, VisitLevel } from "@/types/faculty";
import type { OtherFaculty } from "@/types/subscription";

export interface VisitYear extends AccessYear {
  /** Level slug and name ("3a", "3ème année"). */
  slug: string;
  name: string;
}

export interface VisitSubscription {
  facultyYearId: string;
  startsAt: Date;
  expiresAt: Date;
}

export interface VisitsInput {
  /** Every faculty (hidden ones too: a subscription there still names its faculty), in picker order. */
  faculties: (FacultyRef & { isActive: boolean })[];
  /** Every faculty year of every faculty, in level order. */
  years: VisitYear[];
  /** The student's subscriptions not expired yet (running and future renewals). */
  subscriptions: VisitSubscription[];
  /** `homeFacultyOf` of all their subscriptions. */
  principalFacultyId: string | null;
  now: Date;
}

/**
 * Visible faculties the student can open, each with its open levels and where each comes from.
 * Order: the principal faculty, then other faculties with a direct subscription, then the
 * visited ones, each group in picker order. Hidden faculties never appear (V3).
 */
export function buildVisitableFaculties(input: VisitsInput): VisitableFaculty[] {
  const yearById = new Map(input.years.map((y) => [y.id, y]));
  const facultyById = new Map(input.faculties.map((f) => [f.id, f]));
  const now = input.now.getTime();

  // Latest expiry per faculty year (renewals included), and the years running now
  const latest = new Map<string, Date>();
  const running: VisitYear[] = [];
  for (const s of input.subscriptions) {
    const year = yearById.get(s.facultyYearId);
    if (!year || s.expiresAt.getTime() <= now) continue;
    const known = latest.get(year.id);
    if (!known || s.expiresAt > known) latest.set(year.id, s.expiresAt);
    if (s.startsAt.getTime() <= now && !running.some((r) => r.id === year.id)) running.push(year);
  }

  const result: VisitableFaculty[] = [];
  for (const faculty of input.faculties) {
    if (!faculty.isActive) continue;
    const own = input.years.filter((y) => y.facultyId === faculty.id);
    const access = facultyAccess({
      role: "USER",
      facultyId: faculty.id,
      facultyActive: true,
      staffFacultyIds: [],
      subscribedYears: running,
      facultyYears: own,
    });
    if (access.length === 0) continue;

    const residanat = running.find((r) => r.facultyId === faculty.id && r.unlocksAllYears);
    const levels: VisitLevel[] = [];
    for (const year of own) {
      const a = access.find((x) => x.id === year.id);
      if (!a || a.via === "staff") continue;
      const base = { facultyYearId: year.id, slug: year.slug, name: year.name, levelShort: levelShort(year) };
      if (a.via === "visit") {
        // Several faculties may give it: the one lasting longest names the source
        const source = a.fromFacultyYearIds
          .map((id) => ({ year: yearById.get(id)!, until: latest.get(id)! }))
          .sort((x, y) => y.until.getTime() - x.until.getTime())[0];
        const from = facultyById.get(source.year.facultyId);
        levels.push({
          ...base,
          via: "visit",
          fromLabel: `${levelShort(source.year)} · ${from?.name ?? ""}`,
          fromFacultySlug: from?.slug ?? null,
          fromFacultyName: from?.name ?? null,
          fromLevelSlug: source.year.slug,
          expiresAt: source.until.toISOString(),
        });
        continue;
      }
      const until = a.via === "direct" ? latest.get(year.id) : residanat && latest.get(residanat.id);
      levels.push({
        ...base,
        via: a.via,
        fromLabel: null,
        fromFacultySlug: null,
        fromFacultyName: null,
        fromLevelSlug: null,
        expiresAt: (until ?? input.now).toISOString(),
      });
    }
    if (levels.length === 0) continue;
    const { id, slug, name, fullName, code, color, emblemKey } = faculty;
    result.push({
      faculty: { id, slug, name, fullName, code, color, emblemKey },
      levels,
      isHome: levels.some((l) => l.via === "direct"),
      isPrincipal: faculty.id === input.principalFacultyId,
    });
  }

  const rank = (v: VisitableFaculty) => (v.isPrincipal ? 0 : v.isHome ? 1 : 2);
  // Stable sort: picker order inside each group
  return result.sort((a, b) => rank(a) - rank(b));
}

export interface SwitcherRow {
  faculty: FacultyRef;
  level: VisitLevel;
}

/**
 * The "Autres facultés" menu: "Ma faculté" = the levels subscribed directly (principal faculty
 * first), "Visiter" = the levels opened by a visit. Résidanat-opened years aren't listed (the
 * Résidanat row stands for them).
 */
export function switcherGroups(visitable: VisitableFaculty[]): { mine: SwitcherRow[]; visit: SwitcherRow[] } {
  const rows = (via: VisitLevel["via"]) =>
    visitable.flatMap((v) => v.levels.filter((l) => l.via === via).map((level) => ({ faculty: v.faculty, level })));
  return { mine: rows("direct"), visit: rows("visit") };
}

/** The student switcher shows from 2 faculties the student can open. */
export function showsFacultySwitcher(visitable: VisitableFaculty[]): boolean {
  return visitable.length >= 2;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Shell subscriptions of the years this faculty opens by a visit: the expiry is the source
 * subscription's latest one, `daysLeft` counted like the direct ones.
 */
export function visitSubscriptions(visitable: VisitableFaculty[], facultyId: string, now: Date): ShellSubscription[] {
  const here = visitOf(visitable, facultyId);
  if (!here) return [];
  return here.levels
    .filter((l) => l.via === "visit")
    .map((l) => ({
      id: `visit:${l.facultyYearId}`,
      facultyYearId: l.facultyYearId,
      unlocksAllYears: false,
      yearName: l.name,
      expiresAt: l.expiresAt,
      daysLeft: Math.ceil((new Date(l.expiresAt).getTime() - now.getTime()) / DAY_MS),
      via: "visit" as const,
      fromLabel: l.fromLabel,
      fromFacultySlug: l.fromFacultySlug,
      fromLevelSlug: l.fromLevelSlug,
    }));
}

/** Picker card badge of a visited faculty: "Accès 3A", "Accès 3A, Résidanat". */
export function pickerVisitBadge(levels: VisitLevel[]): string {
  return `Accès ${levels.map((l) => l.levelShort).join(", ")}`;
}

/** The current faculty's entry, if the student can open it. */
export function visitOf(visitable: VisitableFaculty[], facultyId: string): VisitableFaculty | undefined {
  return visitable.find((v) => v.faculty.id === facultyId);
}

/**
 * "En visite · via Alger": the chip under the logo when every open level of this faculty is a
 * visit (no direct or Résidanat subscription here). The source with the latest expiry.
 */
export function visitChip(visitable: VisitableFaculty[], facultyId: string): VisitLevel | null {
  const here = visitOf(visitable, facultyId);
  if (!here || here.levels.some((l) => l.via !== "visit")) return null;
  return [...here.levels].sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0] ?? null;
}

/**
 * `NoActiveYearCard`: "Ta 3ème année est ouverte à : Alger, Oran", per level the student has
 * elsewhere (direct or visit), the current faculty left out.
 */
export function openElsewhere(
  visitable: VisitableFaculty[],
  facultyId: string,
): { levelName: string; faculties: { slug: string; name: string; levelSlug: string }[] }[] {
  const byLevel = new Map<string, { levelName: string; faculties: { slug: string; name: string; levelSlug: string }[] }>();
  for (const v of visitable) {
    if (v.faculty.id === facultyId) continue;
    for (const l of v.levels) {
      if (l.via === "residanat") continue;
      const entry = byLevel.get(l.slug) ?? { levelName: l.name, faculties: [] };
      entry.faculties.push({ slug: v.faculty.slug, name: v.faculty.name, levelSlug: l.slug });
      byLevel.set(l.slug, entry);
    }
  }
  return [...byLevel.values()];
}

/**
 * "Tes autres facultés" on the subscription page: the other faculties the student can open,
 * direct ones first, visits marked; Résidanat-opened years left out (the Résidanat row says it).
 */
export function otherFaculties(visitable: VisitableFaculty[], facultyId: string): OtherFaculty[] {
  return visitable
    .filter((v) => v.faculty.id !== facultyId)
    .map((v) => ({
      id: v.faculty.id,
      slug: v.faculty.slug,
      name: v.faculty.name,
      code: v.faculty.code,
      color: v.faculty.color,
      emblemKey: v.faculty.emblemKey,
      visiting: !v.isHome,
      years: v.levels.filter((l) => l.via !== "residanat").map((l) => ({ name: l.name, expiresAt: l.expiresAt })),
    }));
}

/** The offer note of a level this faculty opens by a visit (V5), keyed by FacultyYear id. */
export function includedOffers(
  visitable: VisitableFaculty[],
  facultyId: string,
): Map<string, { facultyName: string; facultySlug: string; levelSlug: string }> {
  const included = new Map<string, { facultyName: string; facultySlug: string; levelSlug: string }>();
  for (const l of visitOf(visitable, facultyId)?.levels ?? []) {
    if (l.via !== "visit" || !l.fromFacultySlug || !l.fromFacultyName || !l.fromLevelSlug) continue;
    included.set(l.facultyYearId, { facultyName: l.fromFacultyName, facultySlug: l.fromFacultySlug, levelSlug: l.fromLevelSlug });
  }
  return included;
}

/** State of an offer on the subscription page and the landing (V5). */
export type OfferState = "residanat" | "visit" | "active" | "buy";

export function offerState(
  offer: { unlocksAllYears: boolean; coverageEnd: string | null; includedBy: unknown | null },
  residanatActive: boolean,
): OfferState {
  // Same order as before part 2: the Résidanat note first, then the year's own coverage
  if (residanatActive && !offer.unlocksAllYears) return "residanat";
  if (offer.coverageEnd) return "active";
  if (offer.includedBy) return "visit";
  return "buy";
}

/**
 * The comment tag of an author (V8 + owner rule of 2026-12-15): their running level in this
 * faculty when they have one, else "Visiteur · Oran" when their home faculty is another one.
 * Staff carry the team badge instead (null here).
 */
export function authorTag(
  author: { staff: boolean; level: string | null; homeFacultyId: string | null; homeFacultyName: string | null },
  facultyId: string,
): { level: string | null; visitor: string | null } {
  if (author.staff) return { level: null, visitor: null };
  if (author.level) return { level: author.level, visitor: null };
  if (author.homeFacultyId && author.homeFacultyId !== facultyId && author.homeFacultyName) {
    return { level: null, visitor: author.homeFacultyName };
  }
  return { level: null, visitor: null };
}

/**
 * What one running subscription opens elsewhere by visit (cross-faculty part 3, admin user
 * page): ["3A · Oran", "3A · Constantine"], in the given faculty order. Same rule as access
 * (`facultyAccess`): visible faculties and visible years only, Résidanat opens Résidanat.
 */
export function visitsOpenedBy(
  subscribed: AccessYear,
  faculties: { id: string; name: string; isActive: boolean; years: VisitYear[] }[],
): string[] {
  return faculties.flatMap((f) => {
    if (f.id === subscribed.facultyId) return [];
    const access = facultyAccess({
      role: "USER",
      facultyId: f.id,
      facultyActive: f.isActive,
      staffFacultyIds: [],
      subscribedYears: [subscribed],
      facultyYears: f.years,
    });
    return f.years.filter((y) => access.some((a) => a.id === y.id && a.via === "visit")).map((y) => `${levelShort(y)} · ${f.name}`);
  });
}
