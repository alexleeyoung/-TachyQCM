// Free trial rules (free-trial roadmap T1–T15). Pure: the clock and the env are passed in.

import { formatTime } from "@/lib/format";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** The trial-ended popup shows for this many days after the end (T14). */
export const TRIAL_ENDED_POPUP_DAYS = 7;
export const MAX_TRIAL_DAYS = 30;

/** `FREE_TRIAL_DAYS` (T10): an integer 1–30, anything else turns the trial off (0). */
export function trialDays(env: Record<string, string | undefined> = process.env): number {
  const raw = env.FREE_TRIAL_DAYS?.trim() ?? "";
  if (!/^\d+$/.test(raw)) return 0;
  const days = Number(raw);
  return days >= 1 && days <= MAX_TRIAL_DAYS ? days : 0;
}

export type TrialState =
  | { kind: "off" }
  | { kind: "eligible" }
  | { kind: "running"; subscriptionId: string; facultyYearId: string; expiresAt: Date }
  | { kind: "ended"; subscriptionId: string; facultyYearId: string; expiredAt: Date }
  | { kind: "none" };

export interface TrialPeriod {
  id: string;
  facultyYearId: string;
  source: string;
  startsAt: Date;
  expiresAt: Date;
}

export interface TrialStateInput {
  role: string;
  emailVerified: boolean;
  days: number;
  subscriptions: TrialPeriod[];
  now: Date;
}

const covers = (p: TrialPeriod, now: Date) => p.startsAt <= now && p.expiresAt > now;

/** Where a student stands with the free trial (welcome popup, trial popup, ended popup or nothing). */
export function trialState({ role, emailVerified, days, subscriptions, now }: TrialStateInput): TrialState {
  if (days <= 0 || role !== "USER" || !emailVerified) return { kind: "off" };
  if (subscriptions.length === 0) return { kind: "eligible" };

  const trial = subscriptions.find((s) => s.source === "TRIAL");
  if (!trial) return { kind: "none" };
  const paid = subscriptions.filter((s) => s.source !== "TRIAL");

  if (covers(trial, now)) {
    // Bought another level during the trial: a paying student now
    if (paid.some((p) => covers(p, now))) return { kind: "none" };
    return { kind: "running", subscriptionId: trial.id, facultyYearId: trial.facultyYearId, expiresAt: trial.expiresAt };
  }
  if (trial.expiresAt > now) return { kind: "none" }; // not started (never happens: starts at the click)

  const paidAfter = paid.some((p) => p.startsAt >= trial.startsAt && p.startsAt <= now);
  const recent = now.getTime() - trial.expiresAt.getTime() < TRIAL_ENDED_POPUP_DAYS * DAY_MS;
  if (paidAfter || !recent) return { kind: "none" };
  return { kind: "ended", subscriptionId: trial.id, facultyYearId: trial.facultyYearId, expiredAt: trial.expiresAt };
}

/** T4: exact hours from the click. */
export function trialWindow(now: Date, days: number): { startsAt: Date; expiresAt: Date } {
  return { startsAt: new Date(now), expiresAt: new Date(now.getTime() + days * DAY_MS) };
}

export interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  /** Less than 24 hours left (T15). */
  lastDay: boolean;
}

export function timeLeft(expiresAt: Date, now: Date): TimeLeft {
  const ms = Math.max(0, expiresAt.getTime() - now.getTime());
  const totalMinutes = Math.floor(ms / 60_000);
  return {
    days: Math.floor(ms / DAY_MS),
    hours: Math.floor((ms % DAY_MS) / HOUR_MS),
    minutes: totalMinutes % 60,
    lastDay: ms < DAY_MS,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "2 jours et 5 heures", "1 jour", "5 h 12 min", "moins d'une minute". */
export function timeLeftText(left: TimeLeft): string {
  if (left.days > 0) {
    const days = plural(left.days, "jour", "jours");
    return left.hours > 0 ? `${days} et ${plural(left.hours, "heure", "heures")}` : days;
  }
  if (left.hours > 0) return left.minutes > 0 ? `${left.hours} h ${left.minutes} min` : `${left.hours} h`;
  if (left.minutes > 0) return `${left.minutes} min`;
  return "moins d'une minute";
}

/** Compact time left for badges: "2 j 5 h", "5 h 12 min", "12 min", "< 1 min". */
export function shortTimeLeft(left: TimeLeft): string {
  if (left.days > 0) return left.hours > 0 ? `${left.days} j ${left.hours} h` : `${left.days} j`;
  if (left.hours > 0) return left.minutes > 0 ? `${left.hours} h ${left.minutes} min` : `${left.hours} h`;
  if (left.minutes > 0) return `${left.minutes} min`;
  return "< 1 min";
}

export type TrialBadgeTone = "normal" | "warning" | "ended";

/** Sidebar year card line (T15): "Essai gratuit · 2 j 5 h", warning in the last 24 h, then "Essai terminé". */
export function trialBadgeText(expiresAt: Date, now: Date, prefix = "Essai gratuit"): { text: string; tone: TrialBadgeTone } {
  if (expiresAt.getTime() <= now.getTime()) return { text: "Essai terminé", tone: "ended" };
  const left = timeLeft(expiresAt, now);
  return { text: `${prefix} · ${shortTimeLeft(left)}`, tone: left.lastDay ? "warning" : "normal" };
}

/** Share of the trial already used, 0–100 (the running popup's bar). */
export function trialUsedPercent(startsAt: Date, expiresAt: Date, now: Date): number {
  const total = expiresAt.getTime() - startsAt.getTime();
  if (total <= 0) return 100;
  return Math.min(100, Math.max(0, ((now.getTime() - startsAt.getTime()) / total) * 100));
}

const END_DAY_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "Africa/Algiers",
});

/** "vendredi 18 déc. à 14:05" (Algiers time). */
export function trialMoment(date: Date): string {
  return `${END_DAY_FORMAT.format(date)} à ${formatTime(date.toISOString())}`;
}

/** "jusqu'au vendredi 18 déc. à 14:05" (Algiers time). */
export function trialEndText(expiresAt: Date): string {
  return `jusqu'au ${trialMoment(expiresAt)}`;
}

/** A locked session whose year's only periods were trials (lock screen, history card). */
export const TRIAL_LOCKED_TEXT = "Cette session vient de ton essai gratuit. Active ton abonnement pour la reprendre.";

export type TrialRefusal = "off" | "not-student" | "unverified" | "already-used" | "has-subscription" | "not-on-sale";

export const TRIAL_REFUSAL_MESSAGES: Record<TrialRefusal, string> = {
  off: "L'essai gratuit n'est pas disponible pour le moment.",
  "not-student": "L'essai gratuit est réservé aux étudiants.",
  unverified: "Confirme d'abord ton adresse email.",
  "already-used": "Tu as déjà utilisé ton essai gratuit.",
  "has-subscription": "Ton compte a déjà un abonnement : l'essai gratuit est réservé aux nouveaux comptes.",
  "not-on-sale": "Cette année n'est pas disponible dans cette faculté.",
};
