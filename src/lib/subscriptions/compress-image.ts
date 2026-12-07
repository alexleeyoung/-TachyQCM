// Browser-only: shrinks a phone photo (4–8 MB) to ~300 KB before upload.
// The server re-checks the size and the real type anyway.

const MAX_SIDE = 1600;
const QUALITY = 0.8;

interface CompressOptions {
  /** Output type: JPEG for receipts (default), WebP for question images. */
  type?: "image/jpeg" | "image/webp";
  /** File name of the result. */
  name?: string;
}

export async function compressImage(file: File, { type = "image/jpeg", name = "recu.jpg" }: CompressOptions = {}): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
    // Keep the original when it is already smaller (e.g. a small screenshot)
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], name, { type: blob.type || type });
  } catch {
    // Format the browser can't decode (e.g. HEIC on some devices): send as is
    return file;
  }
}
