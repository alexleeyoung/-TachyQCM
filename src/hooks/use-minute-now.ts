"use client";

import { useSyncExternalStore } from "react";

const MINUTE_MS = 60_000;

/** The current minute: stable within a minute, so React re-renders once per minute at most. */
const snapshot = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;

function subscribe(onChange: () => void): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  // Ticks only while the tab is visible (no work in background tabs)
  const sync = () => {
    clearInterval(timer);
    if (document.visibilityState !== "visible") return;
    onChange();
    timer = setInterval(onChange, MINUTE_MS / 4);
  };
  sync();
  document.addEventListener("visibilitychange", sync);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", sync);
  };
}

/**
 * Now, to the minute, for countdowns (free-trial part 2): re-renders when the minute changes
 * while the tab is visible. Text derived from it should carry `suppressHydrationWarning`
 * (the server's minute may differ from the browser's).
 */
export function useMinuteNow(): number {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
