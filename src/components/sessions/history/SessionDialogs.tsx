"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { restartSessionAction } from "@/actions/session-history";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { HistoryDialog } from "@/components/sessions/history/HistoryDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteSummary, restartSummary, restartVariantSummary } from "@/lib/sessions/history";
import { SESSION_NAME_MAX } from "@/lib/sessions/naming";
import { EMPTY_NAME_MESSAGE } from "@/lib/validations/session-history";
import type { HistorySession, RestartVariant } from "@/types/session-history";

interface DialogProps {
  session: HistorySession;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface RestartProps extends DialogProps {
  /** "Refaire ces n questions" (part 3): only the wrong or flagged ones, `count` of them. */
  subset?: { variant: Exclude<RestartVariant, "all">; count: number };
}

/** Nouvelle tentative: stays open with a spinner until the new session opens at question 1. */
export function RestartSessionDialog({ session, open, onOpenChange, subset }: RestartProps) {
  const { slug } = useFaculty();
  const [pending, startTransition] = useTransition();

  function restart() {
    startTransition(async () => {
      // On success the action redirects to the player; it returns only on failure
      const result = await restartSessionAction({ facultySlug: slug, sessionId: session.id, variant: subset?.variant ?? "all" });
      if (result && !result.success) toast.error(result.error);
    });
  }

  return (
    <HistoryDialog
      alert
      open={open}
      onOpenChange={(next) => !pending && onOpenChange(next)}
      title={subset ? `Refaire ${subset.count > 1 ? `ces ${subset.count} questions` : "cette question"} ?` : `Recommencer « ${session.name} » ?`}
      description={subset ? restartVariantSummary(subset.variant, subset.count) : restartSummary(session)}
      confirm={
        <Button className="h-10 md:h-8" loading={pending} onClick={restart}>
          <RotateCcw aria-hidden="true" /> {subset ? "Refaire" : "Recommencer"}
        </Button>
      }
    />
  );
}

interface DeleteProps extends DialogProps {
  onConfirm: () => void;
}

/** Supprimer: the card disappears at once (optimistic), so the dialog closes on confirm. */
export function DeleteSessionDialog({ session, open, onOpenChange, onConfirm }: DeleteProps) {
  return (
    <HistoryDialog
      alert
      open={open}
      onOpenChange={onOpenChange}
      title={`Supprimer « ${session.name} » ?`}
      description={deleteSummary(session.answered, session.mode)}
      confirm={
        <Button className="h-10 bg-danger text-danger-foreground hover:bg-danger/90 md:h-8" onClick={onConfirm}>
          <Trash2 aria-hidden="true" /> Supprimer
        </Button>
      }
    />
  );
}

interface RenameProps extends DialogProps {
  onSave: (name: string) => void;
}

/** Renommer: the name only (Enter saves, Escape closes); an empty name is refused (R3). */
export function RenameSessionDialog({ session, open, onOpenChange, onSave }: RenameProps) {
  const [value, setValue] = useState(session.name);
  const [error, setError] = useState<string | null>(null);
  // Each opening starts again from the current name
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValue(session.name);
      setError(null);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const name = value.trim();
    if (!name) return setError(EMPTY_NAME_MESSAGE);
    if (name !== session.name) onSave(name);
  }

  return (
    <HistoryDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Renommer la session"
      description="Le mode, les questions et ta progression ne changent pas."
      wrap={(content) => (
        <form onSubmit={submit} noValidate>
          {content}
        </form>
      )}
      confirm={
        <Button type="submit" className="h-10 md:h-8" disabled={value.trim() === session.name}>
          Enregistrer
        </Button>
      }
    >
      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={`session-name-${session.id}`}>Nom</Label>
          <span className="text-xs text-muted-foreground tabular-nums" aria-hidden="true">
            {value.length}/{SESSION_NAME_MAX}
          </span>
        </div>
        <Input
          id={`session-name-${session.id}`}
          value={value}
          maxLength={SESSION_NAME_MAX}
          autoFocus
          autoComplete="off"
          enterKeyHint="done"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `session-name-error-${session.id}` : undefined}
          className="h-10"
        />
        {error && (
          <p id={`session-name-error-${session.id}`} className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </HistoryDialog>
  );
}
