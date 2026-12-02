import { z } from "zod";

// Approval codes look like "TQ-7K2P-9XWD": 2 + 4 + 4 letters/digits.
const CODE_LENGTH = 10;

/** Uppercases, drops spaces and dashes, then re-inserts the dashes when the length is right. */
export function normalizeCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[\s-]/g, "");
  if (compact.length !== CODE_LENGTH) return compact;
  return `${compact.slice(0, 2)}-${compact.slice(2, 6)}-${compact.slice(6)}`;
}

/** Formatting while typing: "tq7k2p" → "TQ-7K2P". Never longer than a full code. */
export function formatCodeInput(raw: string): string {
  const compact = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CODE_LENGTH);
  const parts = [compact.slice(0, 2), compact.slice(2, 6), compact.slice(6)].filter(Boolean);
  return parts.join("-");
}

export const CODE_PATTERN = /^[A-Z0-9]{2}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export const redeemCodeSchema = z.object({
  code: z
    .string({ error: "Entre ton code." })
    .transform(normalizeCode)
    .pipe(z.string().regex(CODE_PATTERN, { error: "Le code a le format XX-XXXX-XXXX." })),
});
