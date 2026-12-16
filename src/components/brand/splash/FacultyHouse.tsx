import { NameTag } from "@/components/brand/splash/NameTag";
import { OnPlanet, abovePlanet } from "@/components/brand/splash/SplashStage";

const SCALE = 1.9;
/** Height of the roof above the door, in house units. */
const HEIGHT = 60;

export interface SplashFaculty {
  name: string;
  code: string;
  color: string;
}

/** Lit door (warm light on the ground), shown when the cat is home. Door at (0, 0). */
export function DoorLight() {
  return (
    <g className="splash-door-light">
      <ellipse cx={0} cy={1.2} rx={12} ry={2.6} className="splash-light opacity-60" />
      <path d="M-5.5 0V-8.5A5.5 5.5 0 0 1 5.5-8.5V0Z" className="splash-light splash-ink" />
    </g>
  );
}

/** A faculty's house, door at (0, 0): cream walls, roof and sign in the faculty color. */
function House({ faculty, destination }: { faculty: SplashFaculty; destination: boolean }) {
  return (
    <g className={destination ? "splash-pop" : undefined}>
      <ellipse cx={6} cy={0.6} rx={27} ry={3.6} className="splash-shadow" />
      {/* Side wall (shaded) with its window */}
      <path d="M17 0V-26L29-33V-7Z" className="splash-wall-side splash-ink" />
      <path d="M20.5-9V-18L25.5-21V-12Z" className="splash-window splash-ink" />
      {/* Roof: back plane then chimney */}
      <path d="M0-45L12-52L33-32L21-25Z" className="splash-roof splash-ink" />
      <path d="M19.5-44.8V-55H24.5V-40Z" className="splash-wall-side splash-ink" />
      <path d="M18.5-55H25.5V-57.5H18.5Z" className="splash-roof splash-ink" />
      {/* Front wall and gable (lit) */}
      <path d="M-17 0V-25H-19L0-43L19-25H17V0Z" className="splash-wall splash-ink" />
      <path d="M-15.5-1V-24" className="stroke-white opacity-60" strokeWidth={2} strokeLinecap="round" />
      <path d="M-22-24.5L0-45.5L22-24.5" fill="none" strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" className="splash-ink-stroke" />
      <path d="M-22-24.5L0-45.5L22-24.5" fill="none" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className="splash-roof-trim" />
      {/* Attic window */}
      <circle cx={0} cy={-33} r={3.6} className="splash-window splash-ink" />
      <path d="M-3.4-33H3.4M0-36.4V-29.6" className="splash-ink" strokeWidth={0.9} />
      {/* Sign with the faculty code */}
      <rect x={-11.5} y={-23.5} width={23} height={9.5} rx={2.6} className="splash-sign splash-ink" />
      <text x={0} y={-16.5} textAnchor="middle" fontSize={6.6} fontWeight={800} letterSpacing={0.4} className="fill-white">
        {faculty.code}
      </text>
      {/* Door, lit when the cat is home */}
      <path d="M-5.5 0V-8.5A5.5 5.5 0 0 1 5.5-8.5V0Z" className="splash-door splash-ink" />
      {destination && <DoorLight />}
      <circle cx={3} cy={-4.5} r={0.8} className="splash-eye" />
    </g>
  );
}

/** A faculty's house standing on the planet at `angle` degrees, its name above it in the faculty color. */
export function FacultyHouse({ angle, faculty, destination }: { angle: number; faculty: SplashFaculty; destination: boolean }) {
  const tag = abovePlanet(angle, HEIGHT * SCALE);
  return (
    <g data-faculty-color={faculty.color}>
      <OnPlanet angle={angle} scale={SCALE}>
        <House faculty={faculty} destination={destination} />
      </OnPlanet>
      <NameTag x={tag.x} y={tag.y - 26} name={faculty.name} />
    </g>
  );
}
