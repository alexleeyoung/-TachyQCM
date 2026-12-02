// Where students send the money before uploading their receipt (Algérie Poste / BaridiMob).
// EXAMPLE values, obviously fake: replace with the official account and set isExample to false.
// While isExample is true the block shows an "Exemple" badge and is hidden in production.

export const PAYMENT_DETAILS = {
  isExample: true,
  accountHolder: "TACHYQCM (exemple)",
  ccpNumber: "0000000000",
  ccpKey: "00",
  rip: "00799999000000000000",
} as const;

export function showPaymentDetails(): boolean {
  return !PAYMENT_DETAILS.isExample || process.env.NODE_ENV !== "production";
}

/** Promise shown to students after they upload a receipt. */
export const RECEIPT_REVIEW_DELAY = "sous 24 h";
