"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";

import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";

interface FormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  pending: boolean;
  /** Unsaved changes: closing asks first. */
  dirty: boolean;
  onSubmit: () => void;
  children: React.ReactNode;
}

/**
 * Create / edit form: right sheet from 768px, bottom drawer below, sticky footer
 * with Annuler / submit. Leaving with unsaved changes asks for confirmation.
 */
export function FormSheet({ open, onOpenChange, title, description, submitLabel, pending, dirty, onSubmit, children }: FormSheetProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const formId = useId();

  function requestClose(next: boolean) {
    if (next) return onOpenChange(true);
    if (pending) return;
    if (dirty) return setConfirmLeave(true);
    onOpenChange(false);
  }

  const Title = isDesktop ? SheetTitle : DrawerTitle;
  const Description = isDesktop ? SheetDescription : DrawerDescription;

  const body = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-start gap-3 border-b px-4 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <Title className="text-lg font-semibold">{title}</Title>
          <Description className={description ? "text-sm text-muted-foreground" : "sr-only"}>{description ?? title}</Description>
        </div>
        <Button variant="ghost" size="icon" className="-mt-1 -mr-2" onClick={() => requestClose(false)} aria-label="Fermer">
          <X />
        </Button>
      </div>
      <form
        id={formId}
        className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-4 py-5 sm:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending) onSubmit();
        }}
        noValidate
      >
        {children}
      </form>
      <div className="flex shrink-0 justify-end gap-2 border-t bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <Button type="button" variant="outline" onClick={() => requestClose(false)} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" form={formId} loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {isDesktop ? (
        <Sheet open={open} onOpenChange={requestClose}>
          <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-lg">
            {body}
          </SheetContent>
        </Sheet>
      ) : (
        <Drawer open={open} onOpenChange={requestClose} repositionInputs={false}>
          <DrawerContent className="max-h-[92dvh]">{body}</DrawerContent>
        </Drawer>
      )}
      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title="Quitter sans enregistrer ?"
        description="Tes modifications seront perdues."
        confirmLabel="Quitter"
        destructive
        onConfirm={() => {
          setConfirmLeave(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
