import { masteryLevel } from "@/lib/sessions/insights";

/** Text and SVG fill classes of a success rate: red < 50 %, orange < 70 %, green ≥ 70 %; grey with few answers. */
export function rateStyle(rate: number | null, fewAnswers = false): { text: string; fill: string } {
  if (rate === null || fewAnswers) return { text: "text-muted-foreground", fill: "fill-muted-foreground/40" };
  const level = masteryLevel(rate);
  if (level === "low") return { text: "text-wrong", fill: "fill-wrong" };
  if (level === "medium") return { text: "text-qroc", fill: "fill-qroc" };
  return { text: "text-correct", fill: "fill-correct" };
}
