"use client";

import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { CASE_SHORTCUT_HELP, SHORTCUT_HELP } from "@/lib/sessions/shortcuts";
import { NOTE_MAX, REPORT_MESSAGE_MAX } from "@/lib/validations/player";
import type { MapEntry, ReportReasonCode } from "@/types/player";

// ------------------------------------------------------------
// Finish
// ------------------------------------------------------------

interface FinishDialogProps {
  open: boolean;
  exam: boolean;
  entries: MapEntry[];
  finishing: boolean;
  onOpenChange: (open: boolean) => void;
  onJump: (position: number) => void;
  onConfirm: () => void;
}

function JumpList({ label, positions, onJump }: { label: string; positions: number[]; onJump: (p: number) => void }) {
  if (positions.length === 0) return null;
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
        {positions.map((p) => (
          <Button key={p} variant="outline" size="sm" className="min-w-9 tabular-nums" onClick={() => onJump(p)}>
            {p}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Summary before finishing: unanswered / flagged, each number jumps there. */
export function FinishDialog({ open, exam, entries, finishing, onOpenChange, onJump, onConfirm }: FinishDialogProps) {
  const unanswered = entries.filter((e) => !e.answered).map((e) => e.position);
  const flagged = entries.filter((e) => e.flagged).map((e) => e.position);
  const answered = entries.length - unanswered.length;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{exam ? "Terminer l'examen ?" : "Terminer la session ?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {answered} / {entries.length} questions répondues
            {unanswered.length > 0 ? ` · ${unanswered.length} non répondue${unanswered.length > 1 ? "s" : ""}` : ""}
            {flagged.length > 0 ? ` · ${flagged.length} signalée${flagged.length > 1 ? "s" : ""}` : ""}.{" "}
            {exam ? "Tu ne pourras plus modifier tes réponses, la correction s'affichera." : "Tu verras ton score et toutes les corrections."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <JumpList label="Non répondues" positions={unanswered} onJump={onJump} />
        <JumpList label="Signalées" positions={flagged} onJump={onJump} />
        <AlertDialogFooter>
          <AlertDialogCancel>{exam ? "Continuer l'examen" : "Continuer"}</AlertDialogCancel>
          <Button loading={finishing} onClick={onConfirm}>
            {unanswered.length > 0 ? "Terminer quand même" : "Terminer"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ------------------------------------------------------------
// Quit
// ------------------------------------------------------------

export function QuitDialog({
  open,
  exam,
  completed,
  position,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  exam: boolean;
  completed: boolean;
  position: number;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Quitter la session ?</AlertDialogTitle>
          <AlertDialogDescription>
            {completed
              ? "Tu pourras revenir revoir tes corrections depuis le tableau de bord."
              : `Tes réponses sont enregistrées, tu pourras reprendre à la question ${position}.`}
            {exam && !completed ? " Le chronomètre continue de tourner." : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Rester</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Quitter</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ------------------------------------------------------------
// Clinical case: "Voir les réponses" with unanswered questions (C3)
// ------------------------------------------------------------

export function CaseEmptyDialog({
  open,
  count,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  count: number;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const many = count > 1;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Voir les réponses quand même ?</AlertDialogTitle>
          <AlertDialogDescription>
            {count} question{many ? "s" : ""} sans réponse {many ? "seront comptées fausses" : "sera comptée fausse"}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Continuer le cas</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Voir les réponses</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ------------------------------------------------------------
// Note
// ------------------------------------------------------------

export function NoteDialog({
  open,
  initial,
  saving,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  initial: string;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (note: string) => void;
}) {
  const [note, setNote] = useState(initial);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ma note</DialogTitle>
          <DialogDescription>Privée : toi seul·e la vois. Laisse vide pour la supprimer.</DialogDescription>
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          placeholder="Moyen mnémotechnique, piège, référence du cours…"
          className="min-h-36"
          aria-label="Ma note"
        />
        <p className="text-right text-xs text-muted-foreground tabular-nums">
          {note.length} / {NOTE_MAX}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button loading={saving} onClick={() => onSave(note.trim())}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------
// Report
// ------------------------------------------------------------

const REASONS: { value: ReportReasonCode; label: string }[] = [
  { value: "WRONG_ANSWER", label: "Mauvaise réponse" },
  { value: "TYPO", label: "Faute de frappe" },
  { value: "OUTDATED", label: "Obsolète" },
  { value: "IMAGE_MISSING", label: "Image manquante" },
  { value: "OTHER", label: "Autre" },
];

export function ReportDialog({
  open,
  sending,
  onOpenChange,
  onSend,
}: {
  open: boolean;
  sending: boolean;
  onOpenChange: (open: boolean) => void;
  onSend: (reason: ReportReasonCode, message: string) => void;
}) {
  const [reason, setReason] = useState<ReportReasonCode>("WRONG_ANSWER");
  const [message, setMessage] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Signaler une erreur</DialogTitle>
          <DialogDescription>L&apos;équipe vérifie chaque signalement et corrige la question.</DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason} onValueChange={(v) => setReason(v as ReportReasonCode)} className="grid gap-2 sm:grid-cols-2">
          {REASONS.map((r) => (
            <Label key={r.value} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 has-data-[state=checked]:border-primary/50 has-data-[state=checked]:bg-primary/6">
              <RadioGroupItem value={r.value} />
              {r.label}
            </Label>
          ))}
        </RadioGroup>
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={REPORT_MESSAGE_MAX}
          placeholder="Précise si besoin (facultatif)…"
          aria-label="Message"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button loading={sending} onClick={() => onSend(reason, message.trim())}>
            Envoyer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------
// Keyboard shortcuts
// ------------------------------------------------------------

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Raccourcis clavier</DialogTitle>
          <DialogDescription>Désactivés pendant que tu écris.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2 text-sm">
          {[...SHORTCUT_HELP, ...CASE_SHORTCUT_HELP].map((s) => (
            <li key={s.label} className="flex items-center justify-between gap-4">
              <span>{s.label}</span>
              <KbdGroup>
                {s.keys.map((k, i) => (k === "–" ? <span key={i}>–</span> : <Kbd key={i}>{k}</Kbd>))}
              </KbdGroup>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
