import { NameTag } from "@/components/brand/splash/NameTag";
import { OnPlanet, abovePlanet } from "@/components/brand/splash/SplashStage";

const SCALE = 1.9;
/** Height of the top of the smell above the door, in house units. */
const HEIGHT = 62;

/** Doorway shape (door at (0, 0)), the same as the faculty house's door. */
const DOORWAY = "M-5.5 0V-8.5A5.5 5.5 0 0 1 5.5-8.5V0Z";

/** A fly buzzing on a small loop, wings flapping. */
function Fly({ x, y, late }: { x: number; y: number; late?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={late ? "splash-fly splash-fly-late" : "splash-fly"}>
        <ellipse cx={-1.1} cy={-1.5} rx={1.3} ry={1.7} className="splash-wing" />
        <ellipse cx={1.1} cy={-1.5} rx={1.3} ry={1.7} className="splash-wing" />
        <circle r={1.2} className="splash-fly-body" />
      </g>
    </g>
  );
}

/** A trash can with its lid tipped off and a banana peel; bottom center at (0, 0). */
function TrashCan() {
  return (
    <g>
      <ellipse cx={1} cy={0.5} rx={8} ry={1.8} className="splash-shadow" />
      <path d="M-5 0L-6-10H6L5 0Z" className="splash-can splash-ink" />
      <path d="M-3.2-8V-2M0-8V-2M3.2-8V-2" className="splash-ink" strokeWidth={0.8} />
      <path d="M-7.5-12.5L4.5-15.8L5.1-13.7L-6.9-10.4Z" className="splash-can-lid splash-ink" />
      <path d="M7 0Q8.5-3.5 12-1.6Q10.2-1.2 9.6 0Z" className="splash-peel splash-ink" strokeWidth={0.9} />
    </g>
  );
}

/** The ruined house, door at (0, 0): cracked walls, broken roof, boarded window, hanging door. */
function Ruin() {
  return (
    <g>
      <ellipse cx={2} cy={0.6} rx={30} ry={3.6} className="splash-shadow" />
      <g transform="translate(-27 0)">
        <TrashCan />
      </g>
      <g transform="rotate(-5)">
        {/* Side wall (shaded) with its boarded window */}
        <path d="M17 0V-26L29-33V-7Z" className="splash-ruin-side splash-ink" />
        <path d="M20.5-9V-18L25.5-21V-12Z" className="splash-hole splash-ink" />
        <path d="M19.4-17.5L26.6-12.2M19.4-10.6L26.6-18.8" className="splash-ink-stroke" strokeWidth={3.4} strokeLinecap="round" />
        <path d="M19.4-17.5L26.6-12.2M19.4-10.6L26.6-18.8" className="splash-plank" strokeWidth={2.1} strokeLinecap="round" />
        {/* Broken roof: back plane with a hole, crooked chimney */}
        <path d="M0-45L12-52L24-40L20-37L27-34L21-25Z" className="splash-ruin-roof splash-ink" />
        <path d="M8-44.5L12.5-47.5L15.5-42.5L11-40.5Z" className="splash-hole splash-ink" />
        <path d="M19.5-41V-49L22-47.4L24.5-50.5V-37.5Z" className="splash-ruin-side splash-ink" />
        {/* Front wall and gable, cracked */}
        <path d="M-17 0V-25H-19L0-43L19-25H17V0Z" className="splash-ruin splash-ink" />
        <path d="M-12-23L-9-18.5L-12-14.5L-8.5-9.5M10.5-7L8-3.5L10 0" fill="none" className="splash-ink" strokeWidth={0.9} />
        <path d="M-22-24.5L-8-38M-3.5-42L0-45.5L13-31" fill="none" strokeWidth={4.4} strokeLinecap="round" className="splash-ink-stroke" />
        <path d="M-22-24.5L-8-38M-3.5-42L0-45.5L13-31" fill="none" strokeWidth={2.6} strokeLinecap="round" className="splash-ruin-trim" />
        {/* Broken attic window */}
        <circle cx={0} cy={-33} r={3.6} className="splash-hole splash-ink" />
        <path d="M-2.2-35.4L0-33L-1.2-30.6M0-33L2.4-32" fill="none" className="splash-crack" strokeWidth={0.7} />
        {/* Sign "0/20", hanging crooked */}
        <g transform="rotate(9 0 -19)">
          <rect x={-11.5} y={-23.5} width={23} height={9.5} rx={2.6} className="splash-sign-danger splash-ink" />
          <text x={0} y={-16.4} textAnchor="middle" fontSize={6.6} fontWeight={800} className="fill-white">
            0/20
          </text>
        </g>
        {/* Dark doorway, the door hanging open */}
        <path d={DOORWAY} className="splash-hole splash-ink" />
        <path d="M-5.5 0L-9.5 1.4V-9.4L-5.5-8.8Z" className="splash-ruin-door splash-ink" />
      </g>
      {/* The smell, rising from the trash can and the roof */}
      <path d="M-28-15C-31-18-25-21-28-24C-31-27-25-30-28-33" className="splash-smell" />
      <path d="M-22-17C-25-20-19-23-22-26C-25-29-19-32-22-35" className="splash-smell splash-smell-2" />
      <path d="M8-49C5-52 11-55 8-58C5-61 11-64 8-67" className="splash-smell splash-smell-3" />
      <Fly x={-25} y={-27} />
      <Fly x={3} y={-54} late />
    </g>
  );
}

/** "Échec · 0/20": the ruined house on the planet at `angle` degrees, its red tag above it. */
export function RuinHouse({ angle, name }: { angle: number; name: string }) {
  const tag = abovePlanet(angle, HEIGHT * SCALE);
  return (
    <g>
      <OnPlanet angle={angle} scale={SCALE}>
        <Ruin />
      </OnPlanet>
      <NameTag x={tag.x} y={tag.y - 22} name={name} tone="danger" />
    </g>
  );
}
