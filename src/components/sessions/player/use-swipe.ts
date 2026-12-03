"use client";

import { useRef, type PointerEvent } from "react";

import { swipeDirection } from "@/lib/sessions/swipe";

/** Touch swipe handlers for the question area. Ignored while typing in a field. */
export function useSwipe(onSwipe: (direction: "next" | "prev") => void) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);

  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement;
    if (e.pointerType !== "touch" || target.closest("textarea, input, [data-no-swipe]")) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const direction = swipeDirection(e.clientX - s.x, e.clientY - s.y);
    if (direction) onSwipe(direction);
  };
  const onPointerCancel = () => {
    start.current = null;
  };
  return { onPointerDown, onPointerUp, onPointerCancel };
}
