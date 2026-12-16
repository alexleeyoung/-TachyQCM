// Faculty travel splash: the cat walks from one faculty's house to the other while the new
// faculty loads (spec: context/features/faculty-travel-splash-spec.md). Pure rules: texts,
// timing and which clicks start it. The scene itself is FacultyTravelSplash.

import { visitLabel } from "@/lib/faculty/labels";
import type { FacultyRef, VisitLevel } from "@/types/faculty";

export type TravelFaculty = Pick<FacultyRef, "id" | "slug" | "name" | "code" | "color">;

export interface Travel {
  from: TravelFaculty;
  to: TravelFaculty;
  /** The level opened there (menu row), for the "3ème année · via Alger" line. */
  level: Pick<VisitLevel, "name" | "via" | "fromFacultyName"> | null;
}

/** The cat steps out after this delay (ms). */
export const WALK_DELAY_MS = 150;
/** Walk from door to door (ms). */
export const WALK_MS = 2200;
/** Cat inside the destination house, door light on: the splash may close from here (ms). */
export const ARRIVE_MS = 2500;
/** Fade out (ms). */
export const FADE_MS = 200;
/** Closes anyway after this (slow network, navigation error) (ms). */
export const MAX_MS = 8000;

export interface TravelTexts {
  walking: string;
  arrived: string;
  /** Visits only: "3ème année · via Alger". */
  detail: string | null;
}

export function travelTexts(travel: Travel): TravelTexts {
  const { to, level } = travel;
  const detail =
    level?.via === "visit" ? [level.name, level.fromFacultyName ? visitLabel(level.fromFacultyName) : null].filter(Boolean).join(" · ") : null;
  return { walking: `En route vers ${to.name}…`, arrived: `Bienvenue à ${to.name}`, detail };
}

/** Time before the scene shows its arrival (door light, "Bienvenue à …"); 0 when skipped or reduced. */
export function arrivalDelay(elapsed: number, opts: { skipped: boolean; reduced: boolean }): number {
  if (opts.skipped || opts.reduced) return 0;
  return Math.max(0, ARRIVE_MS - elapsed);
}

/**
 * Time before the splash starts closing (decision J2): once the new page is there and the walk
 * is done (at once when skipped or with reduced motion); never later than MAX_MS.
 */
export function closeDelay(elapsed: number, opts: { arrived: boolean; skipped: boolean; reduced: boolean }): number {
  const hardLimit = Math.max(0, MAX_MS - elapsed);
  if (!opts.arrived) return hardLimit;
  return Math.min(hardLimit, arrivalDelay(elapsed, opts));
}

/**
 * A click that navigates in this tab (main button, no modifier): only those start the splash;
 * the others open a new tab or window (decision J1).
 */
export function isPlainClick(e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

/** Whether a menu row is a move to another faculty (the current one never plays the splash). */
export function startsTravel(currentFacultyId: string, toFacultyId: string): boolean {
  return currentFacultyId !== toFacultyId;
}
