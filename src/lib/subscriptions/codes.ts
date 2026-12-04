import { z } from "zod";

// Approval codes show their faculty: "TQ-ALG-7K2P-9XWD" (prefix + faculty code + 4 + 4).
// Codes made before faculties ("TQ-7K2P-9XWD": 2 + 4 + 4) still work.
const OLD_LENGTH = 10;
const NEW_LENGTH = 13;

/** Uppercases, drops spaces and dashes, then re-inserts the dashes when the length is a known format. */
export function normalizeCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[\s-]/g, "");
  if (compact.length === OLD_LENGTH) return `${compact.slice(0, 2)}-${compact.slice(2, 6)}-${compact.slice(6)}`;
  if (compact.length === NEW_LENGTH) {
    return `${compact.slice(0, 2)}-${compact.slice(2, 5)}-${compact.slice(5, 9)}-${compact.slice(9)}`;
  }
  return compact;
}

/** "TQ-ALG-7K2P-9XWD" from the faculty code ("ALG") and 8 random letters/digits. */
export function formatCode(facultyCode: string, random: string): string {
  const body = random.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z]{3}$/.test(facultyCode) || body.length !== 8) {
    throw new Error("formatCode: needs a 3-letter faculty code and 8 random characters");
  }
  return `TQ-${facultyCode}-${body.slice(0, 4)}-${body.slice(4)}`;
}

/** Formatting while typing: "tq7k2p" → "TQ-7K2P". Never longer than a full code (old format). */
export function formatCodeInput(raw: string): string {
  const compact = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, OLD_LENGTH);
  const parts = [compact.slice(0, 2), compact.slice(2, 6), compact.slice(6)].filter(Boolean);
  return parts.join("-");
}

/** Old format "TQ-7K2P-9XWD" or new format "TQ-ALG-7K2P-9XWD". */
export const CODE_PATTERN = /^(?:[A-Z0-9]{2}-[A-Z0-9]{4}-[A-Z0-9]{4}|[A-Z0-9]{2}-[A-Z]{3}-[A-Z0-9]{4}-[A-Z0-9]{4})$/;

export const redeemCodeSchema = z.object({
  code: z
    .string({ error: "Entre ton code." })
    .transform(normalizeCode)
    .pipe(z.string().regex(CODE_PATTERN, { error: "Le code a le format TQ-XXX-XXXX-XXXX." })),
});

// ------------------------------------------------------------
// Code input (I4): slots without dashes, in the new or the old layout
// ------------------------------------------------------------

export type CodeFormat = "new" | "old";

/** Slot count of each layout: "TQ ALG 7K2P 9XWD" (2-3-4-4) or "TQ 7K2P 9XWD" (2-4-4). */
export const CODE_SLOTS: Record<CodeFormat, number> = { new: NEW_LENGTH, old: OLD_LENGTH };
export const CODE_GROUPS: Record<CodeFormat, number[]> = { new: [2, 3, 4, 4], old: [2, 4, 4] };

/** Letters and digits only, uppercase: what the slots hold. */
export function compactCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** The slots' starting value in the new layout: "TQ" + the current faculty's code, still editable. */
export function codePrefix(facultyCode: string): string {
  return `TQ${facultyCode}`;
}

/**
 * A pasted text that is a whole code, in either format (with or without dashes / spaces):
 * the layout to show and the slots' value. Anything else is null (pasted into the slots as typed).
 */
export function pastedCode(text: string): { format: CodeFormat; value: string } | null {
  const value = compactCode(text);
  if (value.length === NEW_LENGTH && /^[A-Z0-9]{2}[A-Z]{3}/.test(value)) return { format: "new", value };
  if (value.length === OLD_LENGTH) return { format: "old", value };
  return null;
}
