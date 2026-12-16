import { visitLabel } from "@/lib/faculty/labels";
import { formatDate } from "@/lib/format";
import type { ShellSubscription, ShellYear } from "@/types/dashboard";

/** The URL slug is only a request: unknown or inaccessible → first accessible year. */
export function resolveYear(years: ShellYear[], slug: string | null | undefined): ShellYear | undefined {
  return years.find((y) => y.slug === slug) ?? years[0];
}

/** The year's own subscription, else the Résidanat one that unlocks every year. */
export function findYearSubscription(subscriptions: ShellSubscription[], yearId: string) {
  return subscriptions.find((s) => s.facultyYearId === yearId) ?? subscriptions.find((s) => s.unlocksAllYears);
}

/** Under this many days left, the sidebar year card warns and offers "Renouveler". */
export const YEAR_WARNING_DAYS = 30;

/**
 * Line under the year name in the sidebar year card: the expiry, the visit it comes from,
 * or "Accès équipe" for staff opening a year without a subscription. Null: nothing to say.
 */
export function yearCardLine(subscription: ShellSubscription | undefined, isStaff: boolean): string | null {
  if (!subscription) return isStaff ? "Accès équipe" : null;
  const until = formatDate(subscription.expiresAt);
  if (subscription.via === "visit" && subscription.fromLabel) return `Accès via ${subscription.fromLabel} · jusqu'au ${until}`;
  return `expire le ${until}`;
}

/** Line under a year in the year menu: where a visited year comes from, else its expiry. */
export function yearMenuLine(year: ShellYear, subscriptions: ShellSubscription[]): string | null {
  if (year.visitFrom) return visitLabel(year.visitFrom);
  const subscription = findYearSubscription(subscriptions, year.id);
  return subscription ? `expire le ${formatDate(subscription.expiresAt)}` : null;
}
