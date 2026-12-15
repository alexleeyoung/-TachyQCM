// WCAG contrast of the theme tokens: reads the `:root` / `.dark` blocks of globals.css
// and resolves `var(--x)` aliases, so tests can check every text / background pair.

export type ThemeTokens = Record<string, string>;

/** Custom properties of the first block opened by `selector {`, with var() aliases resolved. */
export function readThemeBlock(css: string, selector: string, base: ThemeTokens = {}): ThemeTokens {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`Bloc ${selector} introuvable`);
  const body = css.slice(start, css.indexOf("}", start));
  const tokens: ThemeTokens = { ...base };
  for (const match of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    tokens[match[1]] = match[2].trim();
  }
  return Object.fromEntries(Object.keys(tokens).map((key) => [key, resolveToken(tokens, key)]));
}

function resolveToken(tokens: ThemeTokens, key: string, depth = 0): string {
  const value = tokens[key];
  const alias = /^var\(--([a-z0-9-]+)\)$/.exec(value ?? "");
  if (!alias || depth > 10) return value;
  return resolveToken(tokens, alias[1], depth + 1);
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of a #rrggbb color. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Couleur non hexadécimale : ${hex}`);
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colors (1 … 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
