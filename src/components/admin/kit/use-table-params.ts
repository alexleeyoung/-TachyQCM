"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";

/** Changes to the table's query string; `null` removes a key. */
export type ParamUpdates = Record<string, string | null>;

/**
 * Reads and writes the admin table state in the URL. Any change except the page (or
 * cursor) itself goes back to page 1. The server page re-renders with the new state.
 */
export function useTableParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const hrefWith = useCallback(
    (updates: ParamUpdates): string => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      // Any other change starts over at the first page (offset or cursor pagination)
      if (!("page" in updates)) params.delete("page");
      if (!("cursor" in updates)) params.delete("cursor");
      const search = params.toString();
      return search ? `${pathname}?${search}` : pathname;
    },
    [pathname, searchParams],
  );

  const setParams = useCallback(
    (updates: ParamUpdates) => {
      startTransition(() => router.replace(hrefWith(updates), { scroll: false }));
    },
    [router, hrefWith],
  );

  const listParam = useCallback(
    (key: string): string[] => (searchParams.get(key) ?? "").split(",").filter(Boolean),
    [searchParams],
  );

  return { searchParams, hrefWith, setParams, listParam, pending };
}
