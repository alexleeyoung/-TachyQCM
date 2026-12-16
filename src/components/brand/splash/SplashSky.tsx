/*
 * Splash kit: the night sky behind the planet, filling the whole screen: twinkling stars
 * (cropped to the screen's shape) and the moon in the top right corner. The deep blue gradient
 * itself is the `.splash-scene` background in globals.css.
 */

const STAR = "M0-4.5L1.2-1.2L4.5 0L1.2 1.2L0 4.5L-1.2 1.2L-4.5 0L-1.2-1.2Z";

/** Fixed, evenly spread star positions (same on every render and on the server). */
const STARS = Array.from({ length: 70 }, (_, i) => {
  const x = (i * 137.5) % 1000;
  const y = (i * 271.3 + (i % 7) * 53) % 1000;
  return { x, y, size: 0.5 + ((i * 7) % 10) / 10, late: i % 2 === 1, dot: i % 3 === 0 };
});

export function SplashSky() {
  return (
    <>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
        {STARS.map((s) => (
          <g key={`${s.x}-${s.y}`} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${s.size})`}>
            {s.dot ? (
              <circle r={1.8} className={s.late ? "splash-star splash-twinkle splash-twinkle-late" : "splash-star splash-twinkle"} />
            ) : (
              <path d={STAR} className={s.late ? "splash-star splash-twinkle splash-twinkle-late" : "splash-star splash-twinkle"} />
            )}
          </g>
        ))}
      </svg>
      <svg viewBox="0 0 120 120" className="absolute top-[6%] right-[6%] size-24 sm:size-32" aria-hidden="true">
        <defs>
          <radialGradient id="tq-splash-moon" cx="0.38" cy="0.35" r="0.7">
            <stop offset="0" className="splash-stop-moon" />
            <stop offset="1" className="splash-stop-moon-shade" />
          </radialGradient>
          <radialGradient id="tq-splash-moon-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.45" className="splash-stop-moon" stopOpacity="0.45" />
            <stop offset="1" className="splash-stop-moon" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={60} cy={60} r={58} fill="url(#tq-splash-moon-glow)" />
        <circle cx={60} cy={60} r={30} className="splash-moon splash-ink" strokeWidth={3} />
        <circle cx={50} cy={52} r={7} className="splash-moon-shade" />
        <circle cx={70} cy={70} r={5} className="splash-moon-shade" />
        <circle cx={70} cy={47} r={3.5} className="splash-moon-shade" />
        <circle cx={48} cy={72} r={2.5} className="splash-moon-shade" />
      </svg>
    </>
  );
}
