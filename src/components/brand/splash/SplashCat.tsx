import { LOGO_MARK } from "@/components/brand/LogoMark";

/**
 * The TachyQCM cat walking, side view, facing right, feet at (0, 0): the logo's cat head
 * (pointy ears), a toon-shaded body, a travel backpack and the logo's ECG beat as its tail.
 * Legs and tail move with the `travel-*` classes of globals.css. Needs the `tq-splash-cat`
 * gradient of the scene's <defs>.
 */
function Leg({ x, far, alt }: { x: number; far?: boolean; alt?: boolean }) {
  return (
    <g className={alt ? "splash-leg splash-leg-alt" : "splash-leg"}>
      <line x1={x} y1={-10} x2={x} y2={-1.6} strokeWidth={5.6} strokeLinecap="round" className="stroke-(--splash-ink)" />
      <line
        x1={x}
        y1={-10}
        x2={x}
        y2={-1.6}
        strokeWidth={3.4}
        strokeLinecap="round"
        className={far ? "splash-cat-shade-stroke" : "splash-cat-stroke"}
      />
    </g>
  );
}

const TAIL = "M-10 -12H-14L-16 -18L-18.5 -7L-21 -15H-25";

export function SplashCat() {
  return (
    <g>
      <ellipse cx={1} cy={0.6} rx={14} ry={2.8} className="splash-shadow" />
      <g className="splash-bob">
        <g className="splash-tail">
          <path d={TAIL} fill="none" strokeWidth={5.4} strokeLinecap="round" strokeLinejoin="round" className="stroke-(--splash-ink)" />
          <path d={TAIL} fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="splash-cat-stroke" />
        </g>
        <Leg x={-8} far alt />
        <Leg x={6} far />
        <ellipse cx={0} cy={-12} rx={12.5} ry={7.6} className="splash-cat splash-ink" strokeWidth={1.6} />
        <ellipse cx={2} cy={-8.6} rx={7.4} ry={3} className="splash-cat-belly" />
        <Leg x={-4.5} />
        <Leg x={9} alt />
        {/* Backpack */}
        <rect x={-10} y={-23.5} width={10.5} height={10} rx={3} className="splash-pack splash-ink" />
        <path d="M-10 -19.5H0.5V-17.5A3 3 0 0 1 -2.5 -14.5H-7A3 3 0 0 1 -10 -17.5Z" className="splash-pack-shade" />
        <path d="M-9.4 -22.6Q-4.8 -27 -0.1 -22.6" fill="none" className="splash-ink" strokeWidth={1.2} />
        <line x1={0.5} y1={-21} x2={4} y2={-13} className="splash-ink" strokeWidth={1.4} />
        {/* Head: the logo's cat badge shape */}
        <g transform="translate(5 -33) scale(0.58)">
          <path d={LOGO_MARK.head} className="splash-cat splash-ink" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
          <path d="M6.2 6L10.4 9.6L5.4 11.6Z M25.8 6L21.6 9.6L26.6 11.6Z" className="splash-pink" />
          <ellipse cx={12.5} cy={17} rx={2.3} ry={2.9} className="splash-eye" />
          <ellipse cx={21.5} cy={17} rx={2.3} ry={2.9} className="splash-eye" />
          <circle cx={13.3} cy={15.9} r={0.9} className="fill-white" />
          <circle cx={22.3} cy={15.9} r={0.9} className="fill-white" />
          <ellipse cx={9} cy={21.6} rx={2.2} ry={1.3} className="splash-pink opacity-60" />
          <ellipse cx={25} cy={21.6} rx={2.2} ry={1.3} className="splash-pink opacity-60" />
          <path d="M15.6 20.4H18.4L17 22Z" className="splash-pink" />
          <path d="M17 22Q16 23.8 14.4 23M17 22Q18 23.8 19.6 23" fill="none" className="splash-ink" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </g>
      </g>
    </g>
  );
}
