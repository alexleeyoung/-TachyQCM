// Price of a faculty year, with its optional launch price. Pure.

export interface PricedFacultyYear {
  priceDzd: number;
  promoPriceDzd: number | null;
  promoEndsAt: Date | null;
}

export interface CurrentPrice {
  /** What the student pays now. */
  price: number;
  /** The usual price (equal to `price` when no launch price applies). */
  regularPrice: number;
  /** End of the launch price while it applies, else null. */
  promoEndsAt: Date | null;
}

/** The launch price applies while now < promoEndsAt. */
export function currentPrice(year: PricedFacultyYear, now: Date): CurrentPrice {
  const promoActive =
    year.promoPriceDzd !== null && year.promoEndsAt !== null && now.getTime() < year.promoEndsAt.getTime();
  return promoActive
    ? { price: year.promoPriceDzd!, regularPrice: year.priceDzd, promoEndsAt: year.promoEndsAt }
    : { price: year.priceDzd, regularPrice: year.priceDzd, promoEndsAt: null };
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Africa/Algiers is UTC+1 all year (no daylight saving time). */
const ALGIERS_OFFSET_MS = 60 * 60 * 1000;

/**
 * The admin picks the launch price's last day ("2027-01-31"); `promoEndsAt` stores the first
 * instant without it: midnight starting the next day in Algiers (2027-01-31T23:00Z).
 */
export function promoEndFromDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1) - ALGIERS_OFFSET_MS);
}

/** The last day of a launch price, as the admin typed it ("2027-01-31"). */
export function promoDayOf(promoEndsAt: Date): string {
  return new Date(promoEndsAt.getTime() - 1 + ALGIERS_OFFSET_MS).toISOString().slice(0, 10);
}

/** In the last days of a launch price, the label counts down instead of giving the date. */
export const LAUNCH_COUNTDOWN_DAYS = 7;

const END_DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Africa/Algiers" });

/**
 * "jusqu'au 31 janvier", or "plus que 3 jours" in the last 7 days. `promoEndsAt` is the
 * first instant without the launch price, so the last day shown is the day before it.
 */
export function launchPriceLabel(promoEndsAt: Date, now: Date): string {
  const left = Math.ceil((promoEndsAt.getTime() - now.getTime()) / DAY_MS);
  if (left <= LAUNCH_COUNTDOWN_DAYS) return left <= 1 ? "plus que 1 jour" : `plus que ${left} jours`;
  return `jusqu'au ${END_DAY.format(new Date(promoEndsAt.getTime() - 1))}`;
}
