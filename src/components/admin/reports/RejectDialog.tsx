"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REJECT_NOTE_MAX, REJECT_NOTE_REQUIRED } from "@/lib/admin/reports";
import { plural } from "@/lib/format";

interface RejectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Open reports that will be closed. */
  count: number;
  /** Sub admins explain their rejection (R1); admins may leave it empty. */
  noteRequired?: boolean;
  onConfirm: (note: string) => void;
}

/** "Rejeter…": closes the open reports as rejected, with a note kept in the history. */
export function RejectDialog({ open, onOpenChange, count, noteRequired = false, onConfirm }: RejectDialogProps) {
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const noteId = useId();
  const errorId = useId();

  function confirm() {
    if (noteRequired && !note.trim()) return setMissing(true);
    onConfirm(note.trim());
    setNote("");
    setMissing(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rejeter {count > 1 ? `les ${count} signalements` : "le signalement"} ?</DialogTitle>
          <DialogDescription>
            La question reste telle quelle. {plural(count, "signalement")} passer{count > 1 ? "ont" : "a"} en « Rejeté ». Les étudiants ne reçoivent
            pas d&apos;email.
            {noteRequired && " Un admin pourra relire ta décision et ta note."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={noteId}>{noteRequired ? "Note (obligatoire)" : "Note (facultatif)"}</Label>
          <Textarea
            id={noteId}
            value={note}
            rows={3}
            maxLength={REJECT_NOTE_MAX}
            aria-invalid={missing || undefined}
            aria-describedby={missing ? errorId : undefined}
            placeholder="La correction est conforme au cours du Pr …"
            onChange={(e) => {
              setNote(e.target.value);
              if (e.target.value.trim()) setMissing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                confirm();
              }
            }}
          />
          {missing && (
            <p id={errorId} className="text-sm text-destructive">
              {REJECT_NOTE_REQUIRED}
            </p>
          )}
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
