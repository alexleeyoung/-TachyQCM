"use client";

import { useCallback, useSyncExternalStore } from "react";

// Text size of the player (A− / A+), kept on this device only (spec P6).

const KEY = "tq_player_text_size";
const EVENT = "tq-text-size";
export const TEXT_SIZES = 3;

function read(): number {
  const value = Number(window.localStorage.getItem(KEY));
  return Number.isInteger(value) && value >= 0 && value < TEXT_SIZES ? value : 0;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useTextSize() {
  const size = useSyncExternalStore(subscribe, read, () => 0);
  const set = useCallback((next: number) => {
    const clamped = Math.min(TEXT_SIZES - 1, Math.max(0, next));
    window.localStorage.setItem(KEY, String(clamped));
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { size, increase: () => set(size + 1), decrease: () => set(size - 1) };
}

/** Classes per size: statement, options / explanation. */
export const TEXT_CLASSES = [
  { statement: "text-lg md:text-xl", body: "text-[15px] md:text-base" },
  { statement: "text-xl md:text-2xl", body: "text-base md:text-lg" },
  { statement: "text-2xl md:text-[1.7rem]", body: "text-lg md:text-xl" },
] as const;
