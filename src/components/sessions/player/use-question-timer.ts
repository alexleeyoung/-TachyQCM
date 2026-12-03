"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Seconds the current question was on screen with the tab visible.
 * Restarts when `key` changes; `take()` returns the time and starts over.
 */
export function useQuestionTimer(key: number) {
  const elapsed = useRef(0);
  const since = useRef<number | null>(null);

  useEffect(() => {
    elapsed.current = 0;
    since.current = document.visibilityState === "visible" ? Date.now() : null;
    const onVisibility = () => {
      if (document.visibilityState === "visible") since.current = Date.now();
      else if (since.current !== null) {
        elapsed.current += Date.now() - since.current;
        since.current = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [key]);

  return useCallback(() => {
    const now = Date.now();
    const total = elapsed.current + (since.current !== null ? now - since.current : 0);
    elapsed.current = 0;
    if (since.current !== null) since.current = now;
    return Math.round(total / 1000);
  }, []);
}
