// Module colors cycle the same palette as the sidebar module icons.
const MODULE_TILES = [
  "bg-qcm/12 text-qcm ring-qcm/20",
  "bg-qcs/12 text-qcs ring-qcs/20",
  "bg-qroc/12 text-qroc ring-qroc/20",
  "bg-cas-clinique/12 text-cas-clinique ring-cas-clinique/20",
  "bg-correct/12 text-correct ring-correct/20",
];

const MODULE_DOTS = ["bg-qcm", "bg-qcs", "bg-qroc", "bg-cas-clinique", "bg-correct"];

export function moduleTile(index: number): string {
  return MODULE_TILES[index % MODULE_TILES.length];
}

export function moduleDot(index: number): string {
  return MODULE_DOTS[index % MODULE_DOTS.length];
}
