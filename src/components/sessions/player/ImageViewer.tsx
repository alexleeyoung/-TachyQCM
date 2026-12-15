"use client";

import { Maximize2, Minus, Plus, RotateCcw, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type PointerEvent, type WheelEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

interface View {
  scale: number;
  x: number;
  y: number;
}

const clampScale = (s: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));

/** Thumbnail that opens the full-screen viewer. */
export function QuestionImage({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-no-swipe
        className="group/img relative block h-48 w-full overflow-hidden rounded-xl border bg-muted/40 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-60"
        aria-label={`Agrandir : ${alt}`}
      >
        <Image src={src} alt={alt} fill unoptimized sizes="(min-width: 1024px) 720px, 100vw" className="object-contain p-2" />
        <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-background/90 px-2 py-1 text-xs font-medium shadow-sm">
          <Maximize2 className="size-3.5" aria-hidden="true" /> Agrandir
        </span>
      </button>
      {open && <ImageViewer src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Full-screen image with zoom (pinch, wheel, buttons, double tap) and pan.
 * The transform is written on the element directly: it changes on every pointer move.
 */
export function ImageViewer({ src, alt, onClose, noReferrer = false }: { src: string; alt: string; onClose: () => void; noReferrer?: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const apply = (next: View) => {
    const scale = clampScale(next.scale);
    view.current = scale === 1 ? { scale: 1, x: 0, y: 0 } : { ...next, scale };
    if (layer.current) {
      const { x, y } = view.current;
      layer.current.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    }
    setZoomed(scale > 1);
  };
  const zoomBy = (factor: number) => apply({ ...view.current, scale: view.current.scale * factor });

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onPointerDown = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) pinch.current = { distance: distance(), scale: view.current.scale };
  };
  const onPointerMove = (e: PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      apply({ ...view.current, scale: pinch.current.scale * (distance() / pinch.current.distance) });
    } else if (pointers.current.size === 1 && view.current.scale > 1) {
      apply({ ...view.current, x: view.current.x + e.clientX - prev.x, y: view.current.y + e.clientY - prev.y });
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };
  const onWheel = (e: WheelEvent) => zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
  const onDoubleClick = () => apply(view.current.scale > 1 ? { scale: 1, x: 0, y: 0 } : { ...view.current, scale: 2 });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-h-none w-screen max-w-none flex-col gap-0 rounded-none border-0 bg-black/95 p-0 text-white sm:max-w-none"
      >
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <DialogDescription className="sr-only">
          Pincer ou utiliser la molette pour zoomer, glisser pour déplacer, double-toucher pour revenir.
        </DialogDescription>
        <div
          className="relative flex-1 touch-none overflow-hidden"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onDoubleClick={onDoubleClick}
        >
          <div ref={layer} className="absolute inset-0 origin-center will-change-transform">
            <Image src={src} alt={alt} fill unoptimized sizes="100vw" className="object-contain" draggable={false} referrerPolicy={noReferrer ? "no-referrer" : undefined} />
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <Button variant="secondary" size="icon-lg" onClick={() => zoomBy(1 / 1.4)} aria-label="Dézoomer" disabled={!zoomed}>
            <Minus />
          </Button>
          <Button variant="secondary" size="icon-lg" onClick={() => apply({ scale: 1, x: 0, y: 0 })} aria-label="Taille réelle" disabled={!zoomed}>
            <RotateCcw />
          </Button>
          <Button variant="secondary" size="icon-lg" onClick={() => zoomBy(1.4)} aria-label="Zoomer">
            <Plus />
          </Button>
          <DialogClose asChild>
            <Button variant="secondary" size="lg" className="ml-2">
              <X /> Fermer
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
