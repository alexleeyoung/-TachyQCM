// Browser-only: turns the chosen photo (camera or gallery, any size) into a centered square
// 256 × 256 WebP (PNG where the browser can't encode WebP) before upload. The server checks
// the bytes again (type, size, square).

import { EMBLEM_MAX_BYTES, EMBLEM_SIDE } from "@/lib/admin/faculties";

/** Originals bigger than this aren't even decoded. */
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024;

export type PreparedAvatar = { ok: true; file: File; previewUrl: string } | { ok: false; error: string };

export async function prepareAvatar(original: File): Promise<PreparedAvatar> {
  if (!original.type.startsWith("image/")) return { ok: false, error: "Choisis une image (JPEG, PNG ou WebP)." };
  if (original.size > MAX_ORIGINAL_BYTES) return { ok: false, error: "Photo trop lourde (15 Mo maximum)." };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(original, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "Cette image ne peut pas être lue." };
  }
  const canvas = document.createElement("canvas");
  canvas.width = EMBLEM_SIDE;
  canvas.height = EMBLEM_SIDE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return { ok: false, error: "Ton navigateur ne peut pas préparer la photo." };
  }
  // Centered square crop
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, EMBLEM_SIDE, EMBLEM_SIDE);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) return { ok: false, error: "Ton navigateur ne peut pas préparer la photo." };
  if (blob.size > EMBLEM_MAX_BYTES) return { ok: false, error: `La photo dépasse ${EMBLEM_MAX_BYTES / 1024} Ko même réduite.` };
  const ext = blob.type === "image/webp" ? "webp" : "png";
  const file = new File([blob], `photo.${ext}`, { type: blob.type || "image/png" });
  return { ok: true, file, previewUrl: URL.createObjectURL(blob) };
}
