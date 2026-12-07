// Question and clinical-case images (admin part 6), pure: limits, object keys and the URL
// check shared by the form, the upload action and the save services.

import { detectImageType, type ReceiptImageType } from "@/lib/subscriptions/receipts";

/** After compression in the browser (max 1600 px, WebP). */
export const CONTENT_IMAGE_MAX_BYTES = 1024 * 1024;
export const CONTENT_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const IMAGE_ALT_MAX = 200;
/** Every content image lives under this prefix of the public bucket (the cleanup cron only looks there). */
export const CONTENT_IMAGE_PREFIX = "questions/";

export type ContentImageProblem = "not_image" | "too_large" | "empty";

export const CONTENT_IMAGE_ERRORS: Record<ContentImageProblem, string> = {
  empty: "Choisis une image.",
  not_image: "Ce fichier n'est pas une image JPEG, PNG ou WebP.",
  too_large: `L'image dépasse ${CONTENT_IMAGE_MAX_BYTES / 1024 / 1024} Mo même compressée.`,
};

/** The real type from the magic bytes and the size (never the file name or the browser's type). */
export function checkContentImage(bytes: Uint8Array): { ok: true; type: ReceiptImageType } | { ok: false; problem: ContentImageProblem } {
  if (bytes.length === 0) return { ok: false, problem: "empty" };
  const type = detectImageType(bytes);
  if (!type) return { ok: false, problem: "not_image" };
  if (bytes.length > CONTENT_IMAGE_MAX_BYTES) return { ok: false, problem: "too_large" };
  return { ok: true, type };
}

/** `questions/<facultyId>/<yyyy>/<random>.<ext>`: next to the emblems (`faculties/…`), never mixed with them. */
export function contentImageKey(facultyId: string, now: Date, random: string, ext: ReceiptImageType["ext"]): string {
  return `${CONTENT_IMAGE_PREFIX}${facultyId}/${now.getUTCFullYear()}/${random}.${ext}`;
}

/** Public URL of an object key (`NEXT_PUBLIC_R2_PUBLIC_URL`, with or without a trailing slash). */
export function publicObjectUrl(base: string, key: string): string {
  return `${base.replace(/\/+$/, "")}/${key}`;
}

/**
 * May this URL be saved on a question or case of this faculty? Its own uploads only
 * (under `questions/<facultyId>/` of the public bucket), or the value already stored
 * (older content such as the seed's placeholders keeps working).
 */
export function isAllowedImageUrl(url: string, opts: { publicBase: string | undefined; facultyId: string; previous: string | null }): boolean {
  if (url === opts.previous) return true;
  if (!opts.publicBase) return false;
  return url.startsWith(publicObjectUrl(opts.publicBase, `${CONTENT_IMAGE_PREFIX}${opts.facultyId}/`));
}

/** What screen readers hear when no alt text was typed. */
export function defaultImageAlt(kind: "question" | "case", number: number): string {
  return kind === "case" ? `Image du cas clinique ${number}` : `Image de la question ${number}`;
}
