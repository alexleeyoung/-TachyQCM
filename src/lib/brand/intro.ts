// Intro splash: the cat walks from "Échec · 0/20" to "Réussite · 20/20" when someone enters the
// website (spec: context/features/intro-splash-spec.md). Pure rules: where and when it plays,
// its timing, and the <head> script that hides it before the first paint.

/** sessionStorage key: the intro already played in this tab (decision I1). */
export const INTRO_SEEN_KEY = "tq_intro_seen";
/** Class the <head> script puts on <html> when the intro must not show (CSS hides it). */
export const INTRO_SEEN_CLASS = "tq-intro-seen";
/** Staff areas never show it (decision I2); the code print page is under /admin. */
export const INTRO_EXCLUDED_PREFIXES = ["/admin", "/redaction"] as const;

/**
 * The intro's walk (ms), slower than the travel splash's 2.2 s (owner, 2026-12-16): the
 * `.splash-intro` overrides in globals.css use the same value.
 */
export const INTRO_WALK_MS = 3000;
/** Cat inside the beautiful house, door lit, "Réussite · 20/20" (ms). */
export const INTRO_ARRIVE_MS = 3300;
/** Stays on "20/20" this long before fading, so it can be read: about 5 s in all (ms). */
export const INTRO_HOLD_MS = 1700;
/** Reduced motion: still scene shown this long (ms) (decision I6). */
export const INTRO_REDUCED_MS = 1500;
/** Closes anyway after this (ms) (decision I3). */
export const INTRO_MAX_MS = 6500;
/** Fade out (ms). */
export const INTRO_FADE_MS = 200;

export const INTRO_TEXTS = {
  walking: "De 0/20 à 20/20…",
  arrived: "Réussite · 20/20",
  failure: "Échec",
  success: "Réussite",
  tagline: "Les annales de ta faculté, corrigées.",
} as const;

export function isIntroExcludedPath(path: string): boolean {
  return INTRO_EXCLUDED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Whether the intro plays on this first page of the tab. */
export function shouldShowIntro(path: string, seen: boolean): boolean {
  return !seen && !isIntroExcludedPath(path);
}

interface IntroTiming {
  skipped: boolean;
  reduced: boolean;
}

/** Time before the scene shows its arrival; 0 when skipped or with reduced motion. */
export function introArrivalDelay(elapsed: number, opts: IntroTiming): number {
  if (opts.skipped || opts.reduced) return 0;
  return Math.max(0, INTRO_ARRIVE_MS - elapsed);
}

/** Time before the intro starts fading: at once when skipped, never later than INTRO_MAX_MS. */
export function introCloseDelay(elapsed: number, opts: IntroTiming): number {
  if (opts.skipped) return 0;
  const target = opts.reduced ? INTRO_REDUCED_MS : INTRO_ARRIVE_MS + INTRO_HOLD_MS;
  return Math.max(0, Math.min(target, INTRO_MAX_MS) - elapsed);
}

/**
 * The inline script placed before the intro in the HTML: adds INTRO_SEEN_CLASS to <html> when
 * the intro was seen in this tab or the page is a staff page, so CSS hides it before the first
 * paint. Plain ES5, never throws (sessionStorage may be blocked).
 */
export function introHeadScript(): string {
  const prefixes = JSON.stringify(INTRO_EXCLUDED_PREFIXES);
  return `(function(){try{var p=location.pathname,x=${prefixes},s=false;try{s=sessionStorage.getItem(${JSON.stringify(INTRO_SEEN_KEY)})==="1"}catch(e){}for(var i=0;i<x.length;i++){if(p===x[i]||p.indexOf(x[i]+"/")===0)s=true}if(s)document.documentElement.classList.add(${JSON.stringify(INTRO_SEEN_CLASS)})}catch(e){}})();`;
}
