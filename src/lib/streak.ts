// Pure streak computation, in Algerian time (no dependency).

// "en-CA" formats as YYYY-MM-DD
const DAY_KEY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Algiers",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar day in Africa/Algiers, as "YYYY-MM-DD". */
export function algiersDay(date: Date): string {
  return DAY_KEY.format(date);
}

function previousDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Consecutive days with at least one answer, ending today. If there is no
 * answer yet today, the streak still counts from yesterday.
 */
export function computeStreak(answerDates: Date[], today: Date): number {
  return computeStreakFromDays(answerDates.map(algiersDay), today);
}

/** Longest run of consecutive Algiers days ("YYYY-MM-DD") in `answerDays` (any order, repeats allowed). */
export function longestStreak(answerDays: string[]): number {
  const days = new Set(answerDays);
  let best = 0;
  for (const day of days) {
    if (days.has(previousDay(day))) continue; // not the start of a run
    let length = 1;
    let next = nextDay(day);
    while (days.has(next)) {
      length += 1;
      next = nextDay(next);
    }
    best = Math.max(best, length);
  }
  return best;
}

function nextDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Same as computeStreak, from the Algiers days ("YYYY-MM-DD") that have at least one answer. */
export function computeStreakFromDays(answerDays: string[], today: Date): number {
  const days = new Set(answerDays);
  let day = algiersDay(today);
  if (!days.has(day)) day = previousDay(day);

  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day = previousDay(day);
  }
  return streak;
}
