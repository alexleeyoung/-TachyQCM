"use client";

import { ExternalLink, ImageOff, Maximize2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { ImageViewer } from "@/components/sessions/player/ImageViewer";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface ReceiptImageProps {
  /** Presigned link (5 min); null while loading or when there's no image. */
  src: string | null;
  alt: string;
  loading: boolean;
  /** Shown instead of the image: "Image supprimée le 12/03/2027". */
  missingText: string;
  className?: string;
}

/** The receipt large enough to read the reference; click to zoom full screen. */
export function ReceiptImage({ src, alt, loading, missingText, className }: ReceiptImageProps) {
  const [zoomed, setZoomed] = useState(false);

  if (loading) {
    return (
      <div className={cn("grid", className)} aria-busy="true">
        <span className="sr-only">Chargement du reçu…</span>
        <Skeleton className="size-full min-h-64 rounded-xl" />
      </div>
    );
  }
  if (!src) {
    return (
      <div className={cn("grid min-h-40 place-items-center rounded-xl border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground", className)}>
        <span className="grid justify-items-center gap-2">
          <ImageOff className="size-6" aria-hidden="true" />
          {missingText}
        </span>
      </div>
    );
  }

  return (
    <div className={cn("grid grid-rows-[1fr_auto] gap-2", className)}>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        className="group/img relative min-h-64 w-full overflow-hidden rounded-xl border bg-muted/40 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Agrandir : ${alt}`}
      >
        <Image src={src} alt={alt} fill unoptimized sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain p-2" />
        <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-background/90 px-2 py-1 text-xs font-medium shadow-sm">
          <Maximize2 className="size-3.5" aria-hidden="true" /> Zoomer
        </span>
      </button>
      <a href={src} target="_blank" rel="noreferrer" className="flex items-center gap-1 justify-self-start text-xs text-primary hover:underline">
        <ExternalLink className="size-3" aria-hidden="true" /> Ouvrir dans un onglet (lien valable 5 min)
      </a>
      {zoomed && <ImageViewer src={src} alt={alt} onClose={() => setZoomed(false)} />}
    </div>
  );
}
