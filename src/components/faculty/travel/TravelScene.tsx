import { TravelCat } from "@/components/brand/TravelCat";
import type { TravelFaculty } from "@/lib/faculty/travel";

/*
 * The cartoon planet, viewBox 400 × 440: a whole round planet (center 200, 270, radius 140, so
 * its top is at y 130), the faculty left on the left (−40°), the faculty opened on the right
 * (+40°), each with its name in a tag above it, and the cat walking over the top between them.
 * Toon-shaded 3D: lit and shaded faces, ink outlines, contact shadows. Colors and movement: the
 * `travel-*` classes in globals.css. The sky around it is TravelSky.
 */

const CX = 200;
const CY = 270;
const R = 140;
const HOUSE_ANGLE = 40;
const HOUSE_SCALE = 1.9;

function Defs() {
  return (
    <defs>
      <radialGradient id="tq-travel-atmo" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.84" className="travel-stop-glow" stopOpacity="0.55" />
        <stop offset="1" className="travel-stop-glow" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="tq-travel-ocean" cx="0.34" cy="0.24" r="0.85">
        <stop offset="0" className="travel-stop-ocean-hi" />
        <stop offset="0.5" className="travel-stop-ocean" />
        <stop offset="1" className="travel-stop-ocean-deep" />
      </radialGradient>
      <radialGradient id="tq-travel-shade" cx="0.34" cy="0.24" r="0.82">
        <stop offset="0.5" className="travel-stop-ink" stopOpacity="0" />
        <stop offset="1" className="travel-stop-ink" stopOpacity="0.6" />
      </radialGradient>
      <linearGradient id="tq-travel-land" x1="0" y1={CY - R} x2="0" y2={CY + R} gradientUnits="userSpaceOnUse">
        <stop offset="0" className="travel-stop-land-hi" />
        <stop offset="1" className="travel-stop-land-shade" />
      </linearGradient>
      <linearGradient id="tq-travel-cat" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" className="travel-stop-cat-hi" />
        <stop offset="0.7" className="travel-stop-cat" />
      </linearGradient>
      <radialGradient id="tq-travel-shine" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" className="travel-stop-white" stopOpacity="0.65" />
        <stop offset="1" className="travel-stop-white" stopOpacity="0" />
      </radialGradient>
      <clipPath id="tq-travel-planet">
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
      <circle cx={CX} cy={CY} r={R + 22} fill="url(#tq-travel-atmo)" />
      <circle cx={CX} cy={CY} r={R} fill="url(#tq-travel-ocean)" />
      <g clipPath="url(#tq-travel-planet)">
        <g transform={`translate(0 ${CY - 230})`}>
          {LANDS.map((d) => (
            <path key={d} d={d} className="travel-land travel-ink" />
          ))}
        </g>
        <circle cx={CX} cy={CY} r={R} fill="url(#tq-travel-shade)" />
        <ellipse cx={150} cy={CY - 80} rx={52} ry={17} transform={`rotate(-32 150 ${CY - 80})`} fill="url(#tq-travel-shine)" />
      </g>
      <circle cx={CX} cy={CY} r={R} fill="none" className="travel-ink-thick" />
    </>
  );
}

/** A faculty's house, door at (0, 0): cream walls, roof and sign in the faculty color. */
function House({ faculty, destination }: { faculty: TravelFaculty; destination: boolean }) {
  return (
    <g className={destination ? "travel-pop" : undefined}>
      <ellipse cx={6} cy={0.6} rx={27} ry={3.6} className="travel-shadow" />
      {/* Side wall (shaded) with its window */}
      <path d="M17 0V-26L29-33V-7Z" className="travel-wall-side travel-ink" />
      <path d="M20.5-9V-18L25.5-21V-12Z" className="travel-window travel-ink" />
      {/* Roof: back plane then chimney */}
      <path d="M0-45L12-52L33-32L21-25Z" className="travel-roof travel-ink" />
      <path d="M19.5-44.8V-55H24.5V-40Z" className="travel-wall-side travel-ink" />
      <path d="M18.5-55H25.5V-57.5H18.5Z" className="travel-roof travel-ink" />
      {/* Front wall and gable (lit) */}
      <path d="M-17 0V-25H-19L0-43L19-25H17V0Z" className="travel-wall travel-ink" />
      <path d="M-15.5-1V-24" className="stroke-white opacity-60" strokeWidth={2} strokeLinecap="round" />
      <path d="M-22-24.5L0-45.5L22-24.5" fill="none" strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" className="travel-ink-stroke" />
      <path d="M-22-24.5L0-45.5L22-24.5" fill="none" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className="travel-roof-trim" />
      {/* Attic window */}
      <circle cx={0} cy={-33} r={3.6} className="travel-window travel-ink" />
      <path d="M-3.4-33H3.4M0-36.4V-29.6" className="travel-ink" strokeWidth={0.9} />
      {/* Sign with the faculty code */}
      <rect x={-11.5} y={-23.5} width={23} height={9.5} rx={2.6} className="travel-sign travel-ink" />
      <text x={0} y={-16.5} textAnchor="middle" fontSize={6.6} fontWeight={800} letterSpacing={0.4} className="fill-white">
        {faculty.code}
      </text>
      {/* Door, lit when the cat is home */}
      <path d="M-5.5 0V-8.5A5.5 5.5 0 0 1 5.5-8.5V0Z" className="travel-door travel-ink" />
      {destination && (
        <g className="travel-door-light">
          <ellipse cx={0} cy={1.2} rx={12} ry={2.6} className="travel-light opacity-60" />
          <path d="M-5.5 0V-8.5A5.5 5.5 0 0 1 5.5-8.5V0Z" className="travel-light travel-ink" />
        </g>
      )}
      <circle cx={3} cy={-4.5} r={0.8} className="travel-eye" />
    </g>
  );
}

/** The faculty name in a tag of its color, above the house, upright. */
function NameTag({ x, y, name }: { x: number; y: number; name: string }) {
  const width = name.length * 8 + 24;
  return (
    <g className="travel-float">
      <path d={`M${x - 6} ${y + 12}L${x} ${y + 19}L${x + 6} ${y + 12}Z`} className="travel-label" />
      <rect x={x - width / 2} y={y - 13} width={width} height={26} rx={13} className="travel-label" />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={800} className="fill-white">
        {name}
      </text>
    </g>
  );
}

/** A house standing on the planet at `angle` degrees from its top, its name above it. */
function PlacedHouse({ angle, faculty, destination }: { angle: number; faculty: TravelFaculty; destination: boolean }) {
  const rad = (angle * Math.PI) / 180;
  // Top of the roof: 60 units up the house's own axis from the door
  const top = 60 * HOUSE_SCALE;
  const tagX = CX + (R + top) * Math.sin(rad);
  const tagY = CY - (R + top) * Math.cos(rad) - 26;
  return (
    <g data-faculty-color={faculty.color}>
      <g transform={`rotate(${angle} ${CX} ${CY}) translate(${CX} ${CY - R}) scale(${HOUSE_SCALE})`}>
        <House faculty={faculty} destination={destination} />
      </g>
      <NameTag x={tagX} y={tagY} name={faculty.name} />
    </g>
  );
}

/**
 * The cat walks on its own HTML layer (same size and viewBox as the planet): the browser runs
 * the rotation of an HTML element on the compositor, so the walk stays smooth while the next
 * faculty's page is rendering on the main thread.
 */
export function TravelScene({ from, to }: { from: TravelFaculty; to: TravelFaculty }) {
  return (
    <div className="relative">
      <svg viewBox="0 0 400 440" className="block h-auto w-full overflow-visible" aria-hidden="true">
        <Defs />
        <Planet />
        <PlacedHouse angle={-HOUSE_ANGLE} faculty={from} destination={false} />
        <PlacedHouse angle={HOUSE_ANGLE} faculty={to} destination />
      </svg>
      <div className="travel-orbit pointer-events-none absolute inset-0">
        <div className="travel-cat-appear size-full">
          <svg viewBox="0 0 400 440" className="block size-full overflow-visible" aria-hidden="true">
            <g transform={`translate(${CX} ${CY - R}) scale(1.8)`}>
              <TravelCat />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
