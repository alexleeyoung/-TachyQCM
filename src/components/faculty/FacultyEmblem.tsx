import Image from "next/image";

import { deName } from "@/lib/faculty/labels";
import { cn } from "@/lib/utils";
import type { FacultyRef } from "@/types/faculty";

const SIZES = {
  sm: { box: "size-8 rounded-lg text-[0.625rem]", px: 32 },
  md: { box: "size-11 rounded-xl text-xs", px: 44 },
  lg: { box: "size-16 rounded-2xl text-base", px: 64 },
} as const;

/** Public URL of an emblem in the public R2 bucket, or null when not configured. */
function emblemUrl(key: string): string | null {
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  return base ? `${base.replace(/\/$/, "")}/${key}` : null;
}

interface FacultyEmblemProps {
  faculty: Pick<FacultyRef, "name" | "code" | "emblemKey">;
  size?: keyof typeof SIZES;
  className?: string;
  /** Admin preview: a local image (object URL) or `null` for the monogram; leave out to use `emblemKey`. */
  previewSrc?: string | null;
}

/**
 * The faculty's regional emblem (decision I1) or, until one is uploaded, its monogram:
 * the 3-letter code in a chip of the faculty color. Fixed size: no layout shift.
 * Never the university's official logo or seal.
 */
export function FacultyEmblem({ faculty, size = "md", className, previewSrc }: FacultyEmblemProps) {
  const { box, px } = SIZES[size];
  const src = previewSrc !== undefined ? previewSrc : faculty.emblemKey ? emblemUrl(faculty.emblemKey) : null;

  if (src) {
    return (
      <Image
        // A local preview (blob:) can't go through the image optimizer
        unoptimized={src.startsWith("blob:")}
        src={src}
        alt={`Emblème de la faculté ${deName(faculty.name)}`}
        width={px}
        height={px}
        className={cn("shrink-0 object-contain", box, className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center bg-faculty font-bold tracking-wider text-faculty-foreground ring-1 ring-faculty/20",
        box,
        className,
      )}
    >
      {faculty.code}
    </span>
  );
}
