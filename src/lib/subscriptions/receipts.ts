import { z } from "zod";

/** Under Vercel's 4.5 MB request limit (photos are compressed in the browser first, ~300 KB). */
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;
/** Images are deleted from storage this long after the receipt was reviewed. */
export const RECEIPT_RETENTION_DAYS = 90;

export type ReceiptImageType = { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" };

/** The real type from the first bytes (never trust the file name or the browser's type). */
export function detectImageType(bytes: Uint8Array): ReceiptImageType | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, { error: message })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .default(null);

export const receiptFormSchema = z.object({
  facultyYearId: z.string().trim().min(1, { error: "Choisis une année." }).max(40),
  note: optionalText(500, "500 caractères maximum."),
  paidOn: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), { error: "Date invalide." })
    .transform((v) => (v === "" ? null : new Date(`${v}T00:00:00Z`))),
});

export const REJECTION_REASONS = [
  "Montant incorrect",
  "Reçu illisible",
  "Reçu déjà utilisé",
  "Paiement introuvable",
  "Autre",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const rejectReceiptSchema = z.object({
  proofId: z.string().trim().min(1).max(40),
  reason: z.enum(REJECTION_REASONS, { error: "Choisis un motif." }),
  details: z.string().trim().max(500, { error: "500 caractères maximum." }).optional().default(""),
});

/** "Montant incorrect" or "Autre : le reçu date de 2024". */
export function rejectionMessage(reason: string, details: string): string {
  return details ? `${reason} : ${details}` : reason;
}
