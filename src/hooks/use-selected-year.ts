"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ACTIVE_SUBSCRIPTIONS, ACTIVE_YEARS, resolveYear } from "@/lib/mock-dashboard";

const DAY_MS = 24 * 60 * 60 * 1000;

// Mock data only: evaluated once when the module loads.
const NOW = Date.now();

// The selected study year lives in the URL (?year=3a) so it survives refresh.
export function useSelectedYear() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const year = resolveYear(searchParams.get("year"));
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
