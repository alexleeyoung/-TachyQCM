import { timingSafeEqual } from "node:crypto";

import { purgeReviewedReceiptImages } from "@/server/payment-proofs";

// Daily Vercel cron (vercel.json): deletes receipt images 90 days after review.
// Vercel sends "Authorization: Bearer <CRON_SECRET>"; anything else is refused.
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const purged = await purgeReviewedReceiptImages();
  return Response.json({ purged });
}
