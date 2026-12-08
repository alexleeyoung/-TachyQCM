"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REJECT_NOTE_MAX } from "@/lib/admin/reports";
import { plural } from "@/lib/format";

interface RejectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Open reports that will be closed. */
  count: number;
  onConfirm: (note: string) => void;
}

/** "Rejeter…": closes the open reports as rejected, with an optional note kept in the history. */
export function RejectDialog({ open, onOpenChange, count, onConfirm }: RejectDialogProps) {
  const [note, setNote] = useState("");
  const noteId = useId();

  function confirm() {
    onConfirm(note.trim());
    setNote("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rejeter {count > 1 ? `les ${count} signalements` : "le signalement"} ?</DialogTitle>
          <DialogDescription>
            La question reste telle quelle. {plural(count, "signalement")} passer{count > 1 ? "ont" : "a"} en « Rejeté ». Les étudiants ne reçoivent
            pas d&apos;email.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={noteId}>Note (facultatif)</Label>
          <Textarea
            id={noteId}
            value={note}
            rows={3}
            maxLength={REJECT_NOTE_MAX}
            placeholder="La correction est conforme au cours du Pr …"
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
          <Button variant="destructive" onClick={confirm}>
            Rejeter
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
