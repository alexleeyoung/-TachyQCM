import "server-only";

import { randomBytes } from "node:crypto";

import { AdminError } from "@/lib/admin/action-result";
import {
  checkContentImage,
  CONTENT_IMAGE_ERRORS,
  contentImageKey,
  isAllowedImageUrl,
  publicObjectUrl,
} from "@/lib/admin/content-image";
import { isPublicStorageConfigured, putPublicObject } from "@/lib/r2";

export const IMAGES_DISABLED = "Envoi d'images indisponible : le stockage public (R2_PUBLIC_BUCKET) n'est pas configuré.";
export const IMAGE_NOT_ALLOWED = "Cette image n'a pas été envoyée dans cette faculté : envoie-la de nouveau.";

export type UploadImageResult = { ok: true; url: string } | { ok: false; error: string };

/** Question and case images can be uploaded (public bucket and its URL configured). */
export function contentImagesEnabled(): boolean {
  return isPublicStorageConfigured();
}

/**
 * An image for a question or a case of this faculty, already compressed in the browser.
 * Checked again here (magic bytes, ≤ 1 MB), stored in the public bucket under
 * `questions/<facultyId>/<yyyy>/`, its full URL returned. Nothing points to it until the
 * question or case is saved (unused objects are left for the monthly cleanup, C6).
 */
export async function uploadContentImage(facultyId: string, bytes: Uint8Array, now: Date = new Date()): Promise<UploadImageResult> {
  if (!contentImagesEnabled()) return { ok: false, error: IMAGES_DISABLED };
  const check = checkContentImage(bytes);
  if (!check.ok) return { ok: false, error: CONTENT_IMAGE_ERRORS[check.problem] };
  const key = contentImageKey(facultyId, now, randomBytes(12).toString("base64url"), check.type.ext);
  await putPublicObject(key, bytes, check.type.mime);
  return { ok: true, url: publicObjectUrl(process.env.NEXT_PUBLIC_R2_PUBLIC_URL!, key) };
}

/** A saved image URL must be one of this faculty's uploads, or the value already stored. */
export function assertImageUrl(facultyId: string, url: string | null, previous: string | null): void {
  if (url === null) return;
  if (!isAllowedImageUrl(url, { publicBase: process.env.NEXT_PUBLIC_R2_PUBLIC_URL, facultyId, previous })) throw new AdminError(IMAGE_NOT_ALLOWED);
}
