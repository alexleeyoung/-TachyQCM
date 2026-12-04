// Browser-only: turns the chosen emblem into a 256×256 WebP (PNG where the browser
// can't encode WebP) before upload. The server checks the bytes again.

import { EMBLEM_MAX_BYTES, EMBLEM_SIDE } from "@/lib/admin/faculties";

/** Originals bigger than this aren't even decoded. */
const MAX_ORIGINAL_BYTES = 5 * 1024 * 1024;
/** A photo cropped by hand is rarely exactly square: 2 % tolerance. */
const SQUARE_TOLERANCE = 0.02;

export type PreparedEmblem = { ok: true; file: File } | { ok: false; error: string };

export async function prepareEmblem(original: File): Promise<PreparedEmblem> {
  if (!["image/png", "image/webp"].includes(original.type)) return { ok: false, error: "PNG ou WebP uniquement (pas de SVG ni de JPEG)." };
  if (original.size > MAX_ORIGINAL_BYTES) return { ok: false, error: "Image trop lourde (5 Mo maximum avant réduction)." };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(original);
  } catch {
    return { ok: false, error: "Cette image ne peut pas être lue." };
  }
  const { width, height } = bitmap;
  if (Math.abs(width - height) / Math.max(width, height) > SQUARE_TOLERANCE) {
    bitmap.close();
    return { ok: false, error: `L'image doit être carrée (elle fait ${width} × ${height}).` };
  }

  const canvas = document.createElement("canvas");
  canvas.width = EMBLEM_SIDE;
  canvas.height = EMBLEM_SIDE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { ok: false, error: "Ton navigateur ne peut pas préparer l'image." };
  // Centered square crop of the (almost) square original, transparency kept
  const side = Math.min(width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, EMBLEM_SIDE, EMBLEM_SIDE);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  if (!blob) return { ok: false, error: "Ton navigateur ne peut pas préparer l'image." };
  // Safari < 17 answers PNG when asked for WebP
  const ext = blob.type === "image/webp" ? "webp" : "png";
  if (blob.size > EMBLEM_MAX_BYTES) return { ok: false, error: `L'image dépasse ${EMBLEM_MAX_BYTES / 1024} Ko même réduite.` };
  return { ok: true, file: new File([blob], `embleme.${ext}`, { type: blob.type || "image/png" }) };
}
