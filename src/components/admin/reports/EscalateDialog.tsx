"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ESCALATE_NOTE_MAX } from "@/lib/admin/reports";

interface EscalateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onConfirm: (note: string) => void;
}

/** R2 "Demander à un admin": the reports stay open and the note goes to the admin inbox. */
export function EscalateDialog({ open, onOpenChange, pending, onConfirm }: EscalateDialogProps) {
  const [note, setNote] = useState("");
  const noteId = useId();
  const empty = !note.trim();

  function confirm() {
    if (empty || pending) return;
    onConfirm(note.trim());
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setNote("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Demander à un admin ?</DialogTitle>
          <DialogDescription>
            Les signalements restent ouverts. La question passe en tête de la boîte des admins avec ta note, marquée « Escaladé ».
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={noteId}>Ta note</Label>
          <Textarea
            id={noteId}
            value={note}
            rows={3}
            maxLength={ESCALATE_NOTE_MAX}
            placeholder="Je ne suis pas sûr de la correction : le cours de 2023 dit …"
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                confirm();
              }
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={confirm} disabled={empty} loading={pending}>
            Envoyer à un admin
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
