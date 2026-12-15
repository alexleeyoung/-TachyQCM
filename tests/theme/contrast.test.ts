import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, readThemeBlock } from "@/lib/theme/contrast";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const light = readThemeBlock(css, ":root");
const dark = readThemeBlock(css, ".dark");
const AA = 4.5;

// [text, background] pairs used for body text
const PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "surface"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["muted-foreground", "background"],
  ["muted-foreground", "surface"],
  ["muted-foreground", "muted"],
  ["secondary-foreground", "secondary"],
  ["primary", "background"],
  ["primary", "surface"],
  ["primary-foreground", "primary"],
  ["primary-foreground", "primary-hover"],
  ["accent-foreground", "accent"],
  ["accent-soft-foreground", "accent-soft"],
  ["warning", "warning-soft"],
  ["warning", "surface"],
  ["success", "success-soft"],
  ["success", "surface"],
  ["success-foreground", "success"],
  ["danger", "danger-soft"],
  ["danger", "surface"],
  ["danger-foreground", "danger"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["brand", "background"],
  ["brand-foreground", "brand"],
  ...["qcm", "qcs", "qroc", "cas-clinique"].flatMap((t): [string, string][] => [
    [t, "background"],
    [t, "surface"],
  ]),
  ...["red", "teal", "violet", "amber", "blue", "green", "pink", "slate"].flatMap((c): [string, string][] => [
    [`faculty-${c}`, "background"],
    ["faculty-foreground", `faculty-${c}`],
  ]),
];

describe.each([
  ["light", light],
  ["dark", dark],
])("theme %s", (_, tokens) => {
  it.each(PAIRS)("%s on %s passes WCAG AA", (text, bg) => {
    expect(contrastRatio(tokens[text], tokens[bg])).toBeGreaterThanOrEqual(AA);
  });

  it("keeps success apart from the brand accent", () => {
    expect(tokens.success).not.toBe(tokens.primary);
    expect(tokens.correct).toBe(tokens.success);
    expect(tokens.wrong).toBe(tokens.danger);
  });
});

describe("staff view accents", () => {
  it.each([
    ['[data-view="admin"]', light],
    ['[data-view="editor"]', light],
    ['.dark[data-view="admin"]', dark],
    ['.dark[data-view="editor"]', dark],
  ])("%s keeps text readable", (selector, base) => {
    const view = readThemeBlock(css, selector, base);
    expect(contrastRatio(view["primary-foreground"], view.primary)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(view["accent-foreground"], view.accent)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(view.primary, view.background)).toBeGreaterThanOrEqual(AA);
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white and symmetric", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });
});
