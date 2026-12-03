import type { ShellSubscription, ShellYear } from "@/types/dashboard";

/** The URL slug is only a request: unknown or inaccessible → first accessible year. */
export function resolveYear(years: ShellYear[], slug: string | null | undefined): ShellYear | undefined {
  return years.find((y) => y.slug === slug) ?? years[0];
}

/** The year's own subscription, else the Résidanat one that unlocks every year. */
export function findYearSubscription(subscriptions: ShellSubscription[], yearId: string) {
  return subscriptions.find((s) => s.facultyYearId === yearId) ?? subscriptions.find((s) => s.unlocksAllYears);
}
