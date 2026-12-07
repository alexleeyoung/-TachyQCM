"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface MoveTarget {
  /** "la question 12", "le cas clinique 2". */
  name: string;
  /** Its current place (1-based) among `count`. */
  current: number;
  count: number;
  /** "dans l'examen" / "dans le cas". */
  where: string;
}

interface MoveToPositionDialogProps {
  target: MoveTarget | null;
  pending: boolean;
  onClose: () => void;
  onMove: (to: number) => void;
}

/** "Déplacer en position…": for long exams, faster than many ↑ / ↓. */
export function MoveToPositionDialog({ target, pending, onClose, onMove }: MoveToPositionDialogProps) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        {/* Keyed so the field starts from the current place each time */}
        {target && <MoveForm key={`${target.name}:${target.current}`} target={target} pending={pending} onClose={onClose} onMove={onMove} />}
      </DialogContent>
    </Dialog>
  );
}

function MoveForm({ target, pending, onClose, onMove }: { target: MoveTarget; pending: boolean; onClose: () => void; onMove: (to: number) => void }) {
  const inputId = useId();
  const [value, setValue] = useState(String(target.current));
  const to = Number(value);
  const valid = Number.isInteger(to) && to >= 1 && to <= target.count;

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && to !== target.current) onMove(to);
      }}
    >
      <DialogHeader>
        <DialogTitle>Déplacer en position…</DialogTitle>
        <DialogDescription>
          Place de {target.name} {target.where} (1 à {target.count}).
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor={inputId}>Nouvelle position</Label>
        <Input
          id={inputId}
          type="number"
          inputMode="numeric"
          min={1}
          max={target.count}
          value={value}
          autoFocus
          aria-invalid={!valid || undefined}
          onChange={(e) => setValue(e.target.value)}
          className="w-28 tabular-nums"
        />
        {!valid && <p className="text-xs text-destructive">Entre un nombre de 1 à {target.count}.</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" loading={pending} disabled={!valid || to === target.current}>
          Déplacer
        </Button>
      </DialogFooter>
    </form>
  );
}
