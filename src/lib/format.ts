const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Africa/Algiers",
});

const LONG_DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Africa/Algiers",
});

const RELATIVE_FORMAT = new Intl.RelativeTimeFormat("fr", { numeric: "auto", style: "short" });

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

const PRICE_FORMAT = new Intl.NumberFormat("fr-FR");

// "4 500 DA"
/** "1 examen", "3 examens". Only for words whose plural adds an "s". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? "s" : ""}`;
}

export function formatPrice(dzd: number): string {
  return `${PRICE_FORMAT.format(dzd)} DA`;
}

// "14/09/2027"
const DAY_MONTH_FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Africa/Algiers" });

/** "31 janvier" */
export function formatDayMonth(iso: string): string {
  return DAY_MONTH_FORMAT.format(new Date(iso));
}

export function formatDate(iso: string): string {
  return DATE_FORMAT.format(new Date(iso));
}

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Africa/Algiers" });

/** "12/09/2027" */
export function formatShortDate(iso: string): string {
  return SHORT_DATE_FORMAT.format(new Date(iso));
}

const DATE_TIME_FORMAT =new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});

// "2 décembre 2026 à 14:05"
export function formatDateTime(iso: string): string {
  return DATE_TIME_FORMAT.format(new Date(iso));
}

const TIME_FORMAT = new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: "Africa/Algiers" });

// "14:05"
export function formatTime(iso: string): string {
  return TIME_FORMAT.format(new Date(iso));
}

// "mercredi 2 décembre"
export function formatLongDate(now: number): string {
  return LONG_DATE_FORMAT.format(new Date(now));
}

// "il y a 2 h", "hier", "il y a 3 sem."
export function formatRelative(iso: string, now: number): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return RELATIVE_FORMAT.format(Math.round(seconds / size), unit);
    }
  }
  return "à l'instant";
}
