// Exam timer and time estimates.

import type { MapEntry } from "@/types/player";

/** Answers saved up to 30 s after the deadline still count (network latency). */
export const DEADLINE_GRACE_MS = 30_000;
export const WARNING_MS = 5 * 60_000;
export const DANGER_MS = 60_000;
/** Time spent on one question is capped (tab left open). */
export const MAX_QUESTION_SECONDS = 30 * 60;

export function examDeadline(startedAt: Date | null, timeLimitMinutes: number | null): Date | null {
  if (!startedAt || !timeLimitMinutes) return null;
  return new Date(startedAt.getTime() + timeLimitMinutes * 60_000);
}

export function isPastDeadline(deadline: Date | null, now: Date, graceMs = DEADLINE_GRACE_MS): boolean {
  return deadline !== null && now.getTime() > deadline.getTime() + graceMs;
}

export type TimerLevel = "normal" | "warning" | "danger";

export function timerLevel(remainingMs: number): TimerLevel {
  if (remainingMs <= DANGER_MS) return "danger";
  if (remainingMs <= WARNING_MS) return "warning";
  return "normal";
}

/** "18:42", "1:05:09", never negative. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h > 0 ? 2 : 1, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm.padStart(2, "0")}:${ss}`;
}

const DEFAULT_SECONDS = 90;
const DEFAULT_CASE_SECONDS = 180;

/** Minutes left for the unanswered questions: the student's average, or 1.5 min (3 min in a clinical case). */
export function estimateRemainingMinutes(entries: MapEntry[], avgSeconds: number | null): number {
  const seconds = entries
    .filter((e) => !e.answered)
    .reduce((sum, e) => sum + (avgSeconds ?? (e.caseId ? DEFAULT_CASE_SECONDS : DEFAULT_SECONDS)), 0);
  return Math.ceil(seconds / 60);
}

/** "16 min", "1 h 05". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}
