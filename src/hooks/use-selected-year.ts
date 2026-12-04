"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFacultyPath } from "@/components/faculty/FacultyProvider";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { findYearSubscription, resolveYear } from "@/lib/years";

// The selected study year lives in the URL (?year=3a) so it survives refresh.
// It is validated against the years the user can access (fetched on the server).
export function useSelectedYear() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { years, subscriptions } = useShellData();
  const path = useFacultyPath();

  const year = resolveYear(years, searchParams.get("year"));
  const subscription = year ? findYearSubscription(subscriptions, year.id) : undefined;
  const daysLeft = subscription?.daysLeft ?? null;

  function setYear(newSlug: string) {
    const params = new URLSearchParams(searchParams);
    params.set("year", newSlug);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  /** A student page of the current faculty (`/dashboard` → `/alger/dashboard`), keeping the selected year. */
  function withYear(href: string) {
    return year ? `${path(href)}?year=${year.slug}` : path(href);
  }

  return { activeYears: years, year, subscription, daysLeft, setYear, withYear };
}
