// Tiny formatting of question texts (decision Q4): plain text with line breaks, plus
// `**gras**` and `_italique_`. Never HTML: the result is a list of segments that React
// renders as text, so nothing typed can inject markup.

export interface TextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
}

const BOLD = /\*\*(?=\S)([\s\S]*?\S)\*\*/g;
// `_` only at word edges: "snake_case" and "a_b" stay as they are
const ITALIC = /(^|[^\p{L}\p{N}_])_(?=\S)([^_\n]*?\S)_(?![\p{L}\p{N}_])/gu;

function splitItalic(text: string, bold: boolean): TextSegment[] {
  const out: TextSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(ITALIC)) {
    const start = match.index + match[1].length;
    if (start > last) out.push({ text: text.slice(last, start), bold, italic: false });
    out.push({ text: match[2], bold, italic: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold, italic: false });
  return out;
}

/** "Signe **majeur** et _rare_" → plain, bold, plain, italic segments. Unclosed markers stay as typed. */
export function formatSegments(text: string): TextSegment[] {
  const out: TextSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(BOLD)) {
    if (match.index > last) out.push(...splitItalic(text.slice(last, match.index), false));
    out.push(...splitItalic(match[1], true));
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(...splitItalic(text.slice(last), false));
  return out;
}

/** The text without its markers (excerpts, search, screen-reader labels). */
export function plainText(text: string): string {
  return formatSegments(text)
    .map((s) => s.text)
    .join("");
}
