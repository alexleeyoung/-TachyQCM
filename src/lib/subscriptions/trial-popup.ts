// Which free-trial popup shows, when (free-trial part 2). Pure: the host reads `sessionStorage`.

import { facultyPath } from "@/lib/faculty/paths";
import type { TrialView } from "@/types/trial";

export type TrialPopup = "welcome" | "running" | "ended" | null;

/** Every key starts with this: signing out removes them all. */
export const TRIAL_KEY_PREFIX = "tq_trial_popup:";

/**
 * One popup at a time from the trial view: welcome (only when this faculty sells a level),
 * running (not when a paid period already follows it), ended, else none.
 */
export function popupFor(view: TrialView | null): TrialPopup {
  if (!view) return null;
  if (view.kind === "welcome") return view.offers.length > 0 ? "welcome" : null;
  if (view.kind === "running") return view.paidNext ? null : "running";
  return "ended";
}

/** "tq_trial_popup:welcome", "tq_trial_popup:running:<subId>", "tq_trial_popup:ended:<subId>". */
export function popupSeenKey(view: TrialView): string {
  return view.kind === "welcome" ? `${TRIAL_KEY_PREFIX}welcome` : `${TRIAL_KEY_PREFIX}${view.kind}:${view.subscriptionId}`;
}

/** Starting the trial writes this one too: no running popup right after the start screen. */
export function runningSeenKey(subscriptionId: string): string {
  return `${TRIAL_KEY_PREFIX}running:${subscriptionId}`;
}

const TOP_EXCLUDED = new Set(["admin", "redaction", "settings", "verify-email", "api"]);
/** /<faculty>/sessions/<x> that are pages, not a session's player. */
const SESSION_PAGES = new Set(["new", "qcm", "exam"]);

/**
 * Pages where the popup never opens by itself: the player, the subscription page, the login
 * confirmation, email verification, staff areas and account settings.
 */
export function isPopupExcludedPath(pathname: string): boolean {
  const segments = pathname.split("?")[0].split("/").filter(Boolean);
  const [first, second, third] = segments;
  if (!first) return false;
  if (TOP_EXCLUDED.has(first)) return true;
  if (first === "login" && second === "confirm") return true;
  if (second === "subscription") return true;
  return second === "sessions" && segments.length === 3 && !SESSION_PAGES.has(third);
}

/** Once per visit (`seen` = its key is in `sessionStorage`), never on an excluded page. */
export function shouldShowPopup({ popup, pathname, seen }: { popup: TrialPopup; pathname: string; seen: boolean }): boolean {
  return popup !== null && !seen && !isPopupExcludedPath(pathname);
}

/**
 * "Activer mon abonnement": the trial faculty's subscription page (it may be another faculty than
 * the open one), opening the payment drawer of the trial's level.
 */
export function activateTrialHref(trial: { facultySlug: string; facultyYearId: string }): string {
  return `${facultyPath(trial.facultySlug, "/subscription")}?buy=${trial.facultyYearId}#years`;
}

/**
 * How the running trial opens a year of the shell (sidebar year card): "direct" (the trial's own
 * year, or a year its Résidanat opens here), "visit" (the same level in another faculty), or null.
 * A paid period already following the trial: null (the card shows that period as usual).
 */
export function trialOpensYear(
  trial: TrialView | null,
  subscription: { id: string; via: "direct" | "visit"; fromFacultySlug: string | null; fromLevelSlug: string | null } | undefined,
): "direct" | "visit" | null {
  if (!trial || trial.kind !== "running" || trial.paidNext || !subscription) return null;
  if (subscription.via === "direct") return subscription.id === trial.subscriptionId ? "direct" : null;
  return subscription.fromFacultySlug === trial.facultySlug && subscription.fromLevelSlug === trial.levelSlug ? "visit" : null;
}

/** Removes every trial popup key (sign-out): another account on this tab gets its own popup. */
export function clearTrialPopupKeys(storage: Pick<Storage, "length" | "key" | "removeItem">): void {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(TRIAL_KEY_PREFIX)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}
