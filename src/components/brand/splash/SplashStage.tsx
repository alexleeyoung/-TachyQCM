import type { ReactNode } from "react";

import { SplashCat } from "@/components/brand/splash/SplashCat";

/*
 * Splash kit: the cartoon planet, viewBox 400 × 440: a whole round planet (center 200, 270,
 * radius 140, so its top is at y 130) with whatever stands on it (houses, placed with OnPlanet),
 * and the cat walking over the top from −40° to +40°. Toon-shaded 3D: lit and shaded faces, ink
 * outlines, contact shadows. Colors and movement: the `splash-*` classes in globals.css. The sky
 * around it is SplashSky; the full-screen layer is SplashFrame.
 */

export const PLANET = { cx: 200, cy: 270, r: 140 } as const;
/** Where the start and end houses stand, in degrees from the top of the planet. */
export const HOUSE_ANGLE = 40;

const { cx: CX, cy: CY, r: R } = PLANET;

function Defs() {
  return (
    <defs>
      <radialGradient id="tq-splash-atmo" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.84" className="splash-stop-glow" stopOpacity="0.55" />
        <stop offset="1" className="splash-stop-glow" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="tq-splash-ocean" cx="0.34" cy="0.24" r="0.85">
        <stop offset="0" className="splash-stop-ocean-hi" />
        <stop offset="0.5" className="splash-stop-ocean" />
        <stop offset="1" className="splash-stop-ocean-deep" />
      </radialGradient>
      <radialGradient id="tq-splash-shade" cx="0.34" cy="0.24" r="0.82">
        <stop offset="0.5" className="splash-stop-ink" stopOpacity="0" />
        <stop offset="1" className="splash-stop-ink" stopOpacity="0.6" />
      </radialGradient>
      <linearGradient id="tq-splash-land" x1="0" y1={CY - R} x2="0" y2={CY + R} gradientUnits="userSpaceOnUse">
        <stop offset="0" className="splash-stop-land-hi" />
        <stop offset="1" className="splash-stop-land-shade" />
      </linearGradient>
      <linearGradient id="tq-splash-cat" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" className="splash-stop-cat-hi" />
        <stop offset="0.7" className="splash-stop-cat" />
      </linearGradient>
      <radialGradient id="tq-splash-shine" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" className="splash-stop-white" stopOpacity="0.65" />
        <stop offset="1" className="splash-stop-white" stopOpacity="0" />
      </radialGradient>
      <clipPath id="tq-splash-planet">
        <circle cx={CX} cy={CY} r={R} />
      </clipPath>
    </defs>
  );
}

const LANDS = [
  "M96 96C120 70 160 78 168 98C174 118 152 132 130 134C108 136 88 126 84 112C80 102 88 100 96 96Z",
  "M304 96C280 70 240 78 232 98C226 118 248 132 270 134C292 136 312 126 316 112C320 102 312 100 304 96Z",
  "M180 84C190 76 214 76 222 84C226 92 214 98 200 98C186 98 176 92 180 84Z",
  "M170 160C188 146 226 150 238 170C250 190 240 210 236 232C232 256 220 280 206 286C194 290 190 272 186 254C182 236 160 224 154 206C148 188 156 170 170 160Z",
  "M78 236C90 218 120 220 128 238C136 256 124 280 104 282C86 284 70 268 70 254C70 246 72 240 78 236Z",
  "M282 220C298 210 326 218 330 238C334 260 316 274 298 270C280 266 270 250 272 236C273 228 276 224 282 220Z",
  "M150 330C168 318 214 316 238 326C256 334 252 352 230 358C204 364 168 362 152 352C142 346 142 336 150 330Z",
  "M262 180C268 174 280 176 280 184C280 192 268 194 264 190C260 187 259 183 262 180Z",
  "M118 186C124 180 136 182 136 190C136 198 124 200 120 196C116 193 115 189 118 186Z",
];

function Planet() {
  return (
    <>
      <circle cx={CX} cy={CY} r={R + 22} fill="url(#tq-splash-atmo)" />
      <circle cx={CX} cy={CY} r={R} fill="url(#tq-splash-ocean)" />
      <g clipPath="url(#tq-splash-planet)">
        <g transform={`translate(0 ${CY - 230})`}>
          {LANDS.map((d) => (
            <path key={d} d={d} className="splash-land splash-ink" />
          ))}
        </g>
        <circle cx={CX} cy={CY} r={R} fill="url(#tq-splash-shade)" />
        <ellipse cx={150} cy={CY - 80} rx={52} ry={17} transform={`rotate(-32 150 ${CY - 80})`} fill="url(#tq-splash-shine)" />
      </g>
      <circle cx={CX} cy={CY} r={R} fill="none" className="splash-ink-thick" />
    </>
  );
}

/** Stands its children (drawn with the door / feet at (0, 0)) on the planet at `angle` degrees from the top. */
export function OnPlanet({ angle, scale, children }: { angle: number; scale: number; children: ReactNode }) {
  return <g transform={`rotate(${angle} ${CX} ${CY}) translate(${CX} ${CY - R}) scale(${scale})`}>{children}</g>;
}

/** The point `height` units above the ground at `angle` degrees (to hang a name tag above a house). */
export function abovePlanet(angle: number, height: number): { x: number; y: number } {
  const rad = (angle * Math.PI) / 180;
  return { x: CX + (R + height) * Math.sin(rad), y: CY - (R + height) * Math.cos(rad) };
}

/**
 * The planet with its houses (children, in the planet's SVG) and the cat. The cat walks on its
 * own HTML layer (same size and viewBox as the planet): the browser runs the rotation of an HTML
 * element on the compositor, so the walk stays smooth while the next page is rendering on the
 * main thread.
 */
export function SplashStage({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <svg viewBox="0 0 400 440" className="block h-auto w-full overflow-visible" aria-hidden="true">
        <Defs />
        <Planet />
        {children}
      </svg>
      <div className="splash-orbit pointer-events-none absolute inset-0">
        <div className="splash-cat-appear size-full">
          <svg viewBox="0 0 400 440" className="block size-full overflow-visible" aria-hidden="true">
            <g transform={`translate(${CX} ${CY - R}) scale(1.8)`}>
              <SplashCat />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
