/** Tag colors: the faculty's own (`--faculty`), red for a failure, green for a success. */
export type NameTagTone = "faculty" | "danger" | "success";

const TONE_CLASS: Record<NameTagTone, string> = {
  faculty: "splash-label",
  danger: "splash-label splash-label-danger",
  success: "splash-label splash-label-success",
};

/** Splash kit: a name in a rounded tag with a little pointer, centered on (x, y), floating gently. */
export function NameTag({ x, y, name, tone = "faculty" }: { x: number; y: number; name: string; tone?: NameTagTone }) {
  const width = name.length * 8 + 24;
  const cls = TONE_CLASS[tone];
  return (
    <g className="splash-float">
      <path d={`M${x - 6} ${y + 12}L${x} ${y + 19}L${x + 6} ${y + 12}Z`} className={cls} />
      <rect x={x - width / 2} y={y - 13} width={width} height={26} rx={13} className={cls} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={800} className="fill-white">
        {name}
      </text>
    </g>
  );
}
