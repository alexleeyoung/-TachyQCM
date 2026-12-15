import { cn } from "@/lib/utils";

/**
 * TachyQCM mark: a cat-head badge (pointy ears) with "TQ" inside; the tail of the Q is a
 * small ECG beat. Drawn on a 32 × 32 grid, filled shape + thick strokes, so it stays clear
 * at 16 px. Brand green with linen letters (light), mint with spruce letters (dark).
 * The same paths are in `src/app/icon.svg`; `npm run brand:icons` rebuilds the PNG / ICO.
 */
export const LOGO_MARK = {
  head: "M2 14L4.6 2.6Q5.1 1 6.4 2.1L13 8H19L25.6 2.1Q26.9 1 27.4 2.6L30 14V24Q30 30 24 30H8Q2 30 2 24Z",
  t: "M5.5 13H13.5M9.5 13V24.5",
  q: "M19 13.6A4.7 4.7 0 1 0 19 23A4.7 4.7 0 1 0 19 13.6Z",
  tail: "M22.3 22L23.6 23.7H24.4L25.3 20.9L26.5 26.4L27.5 23.7H28.6",
} as const;

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <path d={LOGO_MARK.head} className="fill-brand" />
      <g
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-brand-foreground"
      >
        <path d={LOGO_MARK.t} />
        <path d={LOGO_MARK.q} />
        <path d={LOGO_MARK.tail} strokeWidth="1.7" />
      </g>
    </svg>
  );
}
