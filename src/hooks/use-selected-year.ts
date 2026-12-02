"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { studyYears, subscriptions } from "@/lib/mock-data";

const DAY_MS = 24 * 60 * 60 * 1000;

// Mock data only: evaluated once when the module loads.
const NOW = Date.now();

const ACTIVE_SUBSCRIPTIONS = subscriptions.filter(
  (s) => new Date(s.expiresAt).getTime() > NOW,
);

const ACTIVE_YEARS = studyYears.filter((y) =>
  ACTIVE_SUBSCRIPTIONS.some((s) => s.studyYearId === y.id),
);

// The selected study year lives in the URL (?year=3a) so it survives refresh.
export function useSelectedYear() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const slug = searchParams.get("year");
  const year = ACTIVE_YEARS.find((y) => y.slug === slug) ?? ACTIVE_YEARS[0];
  const subscription = ACTIVE_SUBSCRIPTIONS.find((s) => s.studyYearId === year?.id);
  const daysLeft = subscription
    ? Math.ceil((new Date(subscription.expiresAt).getTime() - NOW) / DAY_MS)
    : null;

  function setYear(newSlug: string) {
    const params = new URLSearchParams(searchParams);
    params.set("year", newSlug);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  function withYear(href: string) {
    return year ? `${href}?year=${year.slug}` : href;
  }

  return { activeYears: ACTIVE_YEARS, year, subscription, daysLeft, setYear, withYear };
}
