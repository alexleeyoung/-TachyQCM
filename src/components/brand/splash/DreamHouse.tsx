import { DoorLight } from "@/components/brand/splash/FacultyHouse";
import { NameTag } from "@/components/brand/splash/NameTag";
import { OnPlanet, abovePlanet } from "@/components/brand/splash/SplashStage";

const SCALE = 2.1;
/** Height of the top of the flag above the door, in house units. */
const HEIGHT = 66;

const SPARKLE = "M0-3.6L1-1L3.6 0L1 1L0 3.6L-1 1L-3.6 0L-1-1Z";
const FLOWERS = [
  { x: -15, tone: "pink" },
  { x: -11, tone: "yellow" },
  { x: 11, tone: "pink" },
  { x: 15, tone: "yellow" },
] as const;

/** A little picket fence from x1 to x2 (ground at 0). */
function Fence({ x1, x2 }: { x1: number; x2: number }) {
  const posts = Array.from({ length: 4 }, (_, i) => x1 + ((x2 - x1) * i) / 3);
  const d = `${posts.map((x) => `M${x} 0V-7`).join("")}M${x1}-4.6H${x2}`;
  return (
    <g>
      <path d={d} fill="none" strokeWidth={2.6} strokeLinecap="round" className="splash-ink-stroke" />
      <path d={d} fill="none" strokeWidth={1.4} strokeLinecap="round" className="splash-fence" />
    </g>
  );
}

/** Rays bursting around the door when the cat gets home. */
function Burst() {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return `M${(Math.cos(a) * 11).toFixed(2)} ${(-6 + Math.sin(a) * 11).toFixed(2)}L${(Math.cos(a) * 17).toFixed(2)} ${(-6 + Math.sin(a) * 17).toFixed(2)}`;
  }).join("");
  return <path d={rays} fill="none" strokeWidth={1.6} strokeLinecap="round" className="splash-burst" />;
}

/** The beautiful house, door at (0, 0): lit windows, garden, fence, flag, sparkles. */
function Dream() {
  return (
    <g className="splash-pop">
      <ellipse cx={4} cy={0.6} rx={36} ry={4} className="splash-shadow" />
      <path d="M-35 0.4Q-31-4-23-3.6H23Q31-4 35 0.4Z" className="splash-grass splash-ink" />
      <Fence x1={-34} x2={-23} />
      <Fence x1={24} x2={35} />
      {/* Side wall (shaded) with its lit window */}
      <path d="M19 0V-28L32-36V-8Z" className="splash-wall-side splash-ink" />
      <path d="M22.5-10V-20L28.5-23.5V-13.5Z" className="splash-light splash-ink" />
      {/* Roof: back plane, flag on the ridge */}
      <path d="M0-48L13-56L36-35L23-27Z" className="splash-dream-roof splash-ink" />
      <path d="M22-45V-64" className="splash-ink-stroke" strokeWidth={1.4} strokeLinecap="round" />
      <path d="M22-64L33-60.5L22-57Z" className="splash-flag splash-wave splash-ink" />
      {/* Front wall and gable (lit) */}
      <path d="M-19 0V-27H-21L0-47L21-27H19V0Z" className="splash-wall splash-ink" />
      <path d="M-17.5-1V-26" className="stroke-white opacity-60" strokeWidth={2} strokeLinecap="round" />
      <path d="M-24-26.5L0-49.5L24-26.5" fill="none" strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" className="splash-ink-stroke" />
      <path d="M-24-26.5L0-49.5L24-26.5" fill="none" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className="splash-dream-trim" />
      {/* Sign "20/20" in the gable */}
      <rect x={-12.5} y={-39.5} width={25} height={9.5} rx={2.6} className="splash-sign-success splash-ink" />
      <text x={0} y={-32.4} textAnchor="middle" fontSize={6.6} fontWeight={800} className="fill-white">
        20/20
      </text>
      {/* Two lit windows */}
      {[-15.5, 8.5].map((x) => (
        <g key={x}>
          <rect x={x} y={-22} width={7} height={8} rx={1.2} className="splash-light splash-ink" />
          <path d={`M${x + 3.5}-22V-14M${x}-18H${x + 7}`} className="splash-ink" strokeWidth={0.8} />
        </g>
      ))}
      {/* Flowers along the front */}
      {FLOWERS.map((f) => (
        <g key={f.x}>
          <path d={`M${f.x} 0V-2.5`} className="splash-stem" strokeWidth={0.9} />
          <circle cx={f.x} cy={-3.4} r={1.7} className={`splash-flower-${f.tone} splash-ink`} strokeWidth={0.6} />
          <circle cx={f.x} cy={-3.4} r={0.55} className="splash-flower-heart" />
        </g>
      ))}
      {/* Door, lit when the cat is home */}
      <path d="M-5.5 0V-8.5A5.5 5.5 0 0 1 5.5-8.5V0Z" className="splash-door splash-ink" />
      <DoorLight />
      <circle cx={3} cy={-4.5} r={0.8} className="splash-eye" />
      <Burst />
      {[
        { x: -29, y: -38 },
        { x: 31, y: -50 },
        { x: -8, y: -60 },
      ].map((s, i) => (
        <path
          key={`${s.x}`}
          d={SPARKLE}
          transform={`translate(${s.x} ${s.y})`}
          className={i % 2 ? "splash-sparkle splash-twinkle splash-twinkle-late" : "splash-sparkle splash-twinkle"}
        />
      ))}
    </g>
  );
}

/** "Réussite · 20/20": the beautiful house on the planet at `angle` degrees, its green tag above it. */
export function DreamHouse({ angle, name }: { angle: number; name: string }) {
  const tag = abovePlanet(angle, HEIGHT * SCALE);
  return (
    <g>
      <OnPlanet angle={angle} scale={SCALE}>
        <Dream />
      </OnPlanet>
      <NameTag x={tag.x} y={tag.y - 22} name={name} tone="success" />
    </g>
  );
}
