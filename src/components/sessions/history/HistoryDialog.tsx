"use client";

import type { ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";

interface HistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  /** Confirmation dialog ("are you sure?") instead of a plain one with a form. */
  alert?: boolean;
  /** Extra content under the description (a form field). */
  children?: ReactNode;
  /** The confirm button. */
  confirm: ReactNode;
  /** Wraps body and footer (e.g. a form, so Enter submits). */
  wrap?: (content: ReactNode) => ReactNode;
}

/** Dialog of a card action: centered from 768px, bottom sheet below (like "Supprimer mon compte"). */
export function HistoryDialog({ open, onOpenChange, title, description, alert, children, confirm, wrap = (c) => c }: HistoryDialogProps) {
  const desktop = useMediaQuery("(min-width: 768px)");

  if (!desktop) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          {wrap(
            <>
              <DrawerHeader className="text-left">
                <DrawerTitle className="break-words">{title}</DrawerTitle>
                <DrawerDescription>{description}</DrawerDescription>
              </DrawerHeader>
              {children && <div className="px-4">{children}</div>}
              <DrawerFooter className="pb-[calc(1rem+env(safe-area-inset-bottom))]">
                {confirm}
                <DrawerClose asChild>
                  <Button variant="outline" className="h-10">
                    Annuler
                  </Button>
                </DrawerClose>
              </DrawerFooter>
            </>,
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  if (alert) {
    return (
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent className="data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {children}
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            {confirm}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {wrap(
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle className="break-words">{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {children}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Annuler</Button>
              </DialogClose>
              {confirm}
            </DialogFooter>
          </div>,
        )}
      </DialogContent>
    </Dialog>
  );
}
