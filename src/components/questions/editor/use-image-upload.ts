"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";

import { uploadContentImageAction } from "@/actions/admin/cases";
import { CONTENT_IMAGE_ACCEPT, CONTENT_IMAGE_ERRORS, CONTENT_IMAGE_MAX_BYTES } from "@/lib/admin/content-image";
import { compressImage } from "@/lib/subscriptions/compress-image";

const ACCEPTED = CONTENT_IMAGE_ACCEPT.split(",");

/** The image file of a paste (a screenshot), when the clipboard holds no text. */
export function pastedImage(data: DataTransfer | null): File | null {
  if (!data || data.getData("text/plain") !== "") return null;
  return [...data.files].find((f) => f.type.startsWith("image/")) ?? null;
}

/**
 * Compresses in the browser (max 1600 px, WebP), checks the size, then uploads to the
 * faculty's public storage. Resolves to the image URL, or null (a toast says why).
 */
export function useImageUpload(faculty: string) {
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(
    async (file: File): Promise<string | null> => {
      if (!ACCEPTED.includes(file.type)) {
        toast.error(CONTENT_IMAGE_ERRORS.not_image);
        return null;
      }
      setUploading(true);
      try {
        const compressed = await compressImage(file, { type: "image/webp", name: "image.webp" });
        if (compressed.size > CONTENT_IMAGE_MAX_BYTES) {
          toast.error(CONTENT_IMAGE_ERRORS.too_large);
          return null;
        }
        const form = new FormData();
        form.set("faculty", faculty);
        form.set("image", compressed);
        const res = await uploadContentImageAction(form);
        if (!res.success) {
          toast.error(res.error);
          return null;
        }
        return res.data.url;
      } finally {
        setUploading(false);
      }
    },
    [faculty],
  );

  return { uploading, upload };
}
