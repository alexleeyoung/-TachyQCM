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
