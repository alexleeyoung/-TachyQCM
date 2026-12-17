"use client";

import { ArrowRight, CalendarCheck, Check, Globe, GraduationCap, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  activationButton,
  activationDates,
  activationLevel,
  activationSourceText,
  activationTarget,
  pendingSummary,
  popupTitle,
  residanatLine,
  visitLine,
} from "@/lib/notifications/subscription";
import type { ActivationView } from "@/types/activation";

interface ActivationDialogProps {
  open: boolean;
  items: ActivationView[];
  /** All pending activations (the popup shows at most 3, then "+ n autres"). */
  total: number;
  /** Faculty of the page: "Aller à Oran" when the activation is elsewhere. */
  currentFacultySlug: string | null;
  /** Closed in any way (button, ×, Escape, outside, the main button). */
  onClose: () => void;
}

/** A few sparkles around the check (CSS only, still with reduced motion). */
function Celebration() {
  return (
    <div className="relative mx-auto grid size-20 place-items-center" aria-hidden="true">
      <span className="absolute inset-0 rounded-full bg-success-soft motion-safe:animate-pop-in" />
      <span className="relative grid size-12 place-items-center rounded-full bg-success text-success-foreground motion-safe:animate-pop-in">
        <Check className="size-7" strokeWidth={3} />
      </span>
      <Sparkles className="absolute -top-1 -right-2 size-5 text-success motion-safe:animate-pulse" />
      <Sparkles className="absolute bottom-0 -left-3 size-4 text-primary motion-safe:animate-pulse [animation-delay:300ms]" />
    </div>
  );
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-pretty">
      <span className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true">
        {icon}
      </span>
      <span>{children}</span>
    </li>
  );
}

function ActivationRow({ item, detailed }: { item: ActivationView; detailed: boolean }) {
  const residanat = residanatLine(item);
  const visits = visitLine(item);
  return (
    <div className="grid gap-2.5 rounded-xl border bg-muted/30 p-3 text-left">
      <span data-faculty-color={item.facultyColor} className="inline-flex items-center gap-2 text-sm font-semibold">
        <span className="size-2 shrink-0 rounded-full bg-faculty" aria-hidden="true" />
        {activationLevel(item)}
      </span>
      <ul className="grid gap-1.5">
        <Line icon={<CalendarCheck className="size-4" />}>{activationDates(item)}</Line>
        {detailed && residanat && <Line icon={<GraduationCap className="size-4" />}>{residanat}</Line>}
        {detailed && visits && <Line icon={<Globe className="size-4" />}>{visits}</Line>}
      </ul>
      <p className="text-xs text-muted-foreground">{activationSourceText(item)}</p>
    </div>
  );
}

function Body({ items, total }: { items: ActivationView[]; total: number }) {
  const more = pendingSummary(items.length, total);
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <ActivationRow key={item.id} item={item} detailed={items.length === 1} />
      ))}
      {more && <p className="text-center text-sm text-muted-foreground">{more}</p>}
    </div>
  );
}

const SUBTITLE = "Toutes les annales de ton année sont ouvertes. Bonnes révisions !";

/**
 * Success popup (payment success): a check, the level, the dates, how it was activated, and a
 * button to start studying. Centered from 768px, bottom sheet below.
 */
export function ActivationDialog({ open, items, total, currentFacultySlug, onClose }: ActivationDialogProps) {
  const desktop = useMediaQuery("(min-width: 768px)");
  const router = useRouter();
  const first = items[0];
  if (!first) return null;

  const title = popupTitle(items);
  const start = () => {
    onClose();
    router.push(activationTarget(first));
    router.refresh();
  };
  const buttons = (
    <div className="grid gap-2 sm:grid-cols-2">
      <Button variant="outline" className="h-11 sm:order-1" onClick={onClose}>
        Fermer
      </Button>
      <Button className="h-11 sm:order-2" onClick={start} autoFocus>
        {activationButton(first, currentFacultySlug)} <ArrowRight />
      </Button>
    </div>
  );
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  if (!desktop) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[92dvh]" data-blocking-dialog="">
          <div className="grid gap-4 overflow-y-auto px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center">
            <Celebration />
            <div className="grid gap-1">
              <DrawerTitle className="text-xl font-bold">{title}</DrawerTitle>
              <DrawerDescription>{SUBTITLE}</DrawerDescription>
            </div>
            <Body items={items} total={total} />
            {buttons}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-blocking-dialog="">
        <div className="grid gap-4 text-center">
          <Celebration />
          <div className="grid gap-1">
            <DialogTitle className="text-xl font-bold">{title}</DialogTitle>
            <DialogDescription>{SUBTITLE}</DialogDescription>
          </div>
          <Body items={items} total={total} />
          {buttons}
        </div>
      </DialogContent>
    </Dialog>
  );
}
