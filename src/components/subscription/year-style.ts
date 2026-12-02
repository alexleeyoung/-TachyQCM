// One accent per study year (cycles the question-type palette); Résidanat is gold.

export interface YearStyle {
  /** Soft gradient for the card's top band. */
  band: string;
  /** Icon chip background + icon color. */
  chip: string;
}

const PALETTE: YearStyle[] = [
  { band: "from-qcm/15 via-qcm/5", chip: "bg-qcm/15 text-qcm" },
  { band: "from-qcs/15 via-qcs/5", chip: "bg-qcs/15 text-qcs" },
  { band: "from-qroc/15 via-qroc/5", chip: "bg-qroc/15 text-qroc" },
  { band: "from-emerald-500/15 via-emerald-500/5", chip: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  { band: "from-cas-clinique/15 via-cas-clinique/5", chip: "bg-cas-clinique/15 text-cas-clinique" },
  { band: "from-teal-500/15 via-teal-500/5", chip: "bg-teal-500/15 text-teal-600 dark:text-teal-400" },
];

const RESIDANAT: YearStyle = {
  band: "from-amber-400/25 via-amber-400/10",
  chip: "bg-amber-400/20 text-amber-600 dark:text-amber-400",
};

export function yearStyle(index: number, unlocksAllYears: boolean): YearStyle {
  return unlocksAllYears ? RESIDANAT : PALETTE[index % PALETTE.length];
}
