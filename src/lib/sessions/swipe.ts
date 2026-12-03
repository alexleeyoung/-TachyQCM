// Mobile swipe between questions.

export const SWIPE_MIN_PX = 60;

/** Left swipe = next, right swipe = previous; mostly-vertical moves are scrolls. */
export function swipeDirection(dx: number, dy: number, min = SWIPE_MIN_PX): "next" | "prev" | null {
  if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? "next" : "prev";
}
