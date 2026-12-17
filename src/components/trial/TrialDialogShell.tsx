"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

import { BLOCKING_DIALOG_ATTR } from "@/components/shared/overlays";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

interface TrialDialogShellProps {
  open: boolean;
  /** Closed in any way: ×, Escape, outside click, a button. */
  onClose: () => void;
  title: ReactNode;
  description: ReactNode;
  /** Above the title (logo badge, check…). */
  top?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Frame of the free-trial popups: a centered dialog from 768px, a bottom sheet below (like the
 * other popups). Title and description are wired by Radix / vaul; focus returns where it was.
 */
export function TrialDialogShell({ open, onClose, title, description, top, children, className }: TrialDialogShellProps) {
  const desktop = useMediaQuery("(min-width: 768px)");
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };
  const blocking = { [BLOCKING_DIALOG_ATTR]: "" };

  if (!desktop) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[92dvh]" {...blocking}>
          <div className={cn("relative grid gap-4 overflow-y-auto px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]", className)}>
            <Button variant="ghost" size="icon" className="absolute top-1 right-2" onClick={onClose} aria-label="Fermer">
              <X />
            </Button>
            {top}
            <div className="grid gap-1 text-center">
              <DrawerTitle className="text-xl font-bold text-balance">{title}</DrawerTitle>
              <DrawerDescription className="text-pretty">{description}</DrawerDescription>
            </div>
            {children}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" {...blocking}>
        <div className={cn("grid gap-4", className)}>
          {top}
          <div className="grid gap-1 text-center">
            <DialogTitle className="text-xl font-bold text-balance">{title}</DialogTitle>
            <DialogDescription className="text-pretty">{description}</DialogDescription>
          </div>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
