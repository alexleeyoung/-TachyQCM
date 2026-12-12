"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_REASON_LABELS, COMMENT_REPORT_REASONS, REPORT_MESSAGE_MAX, type CommentReportReason } from "@/lib/comments/moderation";
import { cn } from "@/lib/utils";

interface CommentReasonDialogProps<R extends string> {
  /** The chips (default: the comment reasons). */
  reasons?: readonly R[];
  labels?: Record<R, string>;
  messagePlaceholder?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  /** Red confirm button (hide / delete). */
  destructive?: boolean;
  /** "Signaler": an optional message for the team. */
  withMessage?: boolean;
  pending?: boolean;
  /** Resolves true when done (the dialog then closes and resets). */
  onConfirm: (reason: R, message: string | null) => Promise<boolean> | boolean;
}

/** The reasons as chips (one to pick), and an optional message: "Signaler", "Masquer", "Supprimer" (and "Signaler le profil"). */
export function CommentReasonDialog<R extends string = CommentReportReason>({
  reasons = COMMENT_REPORT_REASONS as unknown as readonly R[],
  labels = COMMENT_REASON_LABELS as Record<R, string>,
  messagePlaceholder = "Ce qui ne va pas dans ce commentaire…",
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  withMessage,
  pending,
  onConfirm,
}: CommentReasonDialogProps<R>) {
  const [reason, setReason] = useState<R | null>(null);
  const [message, setMessage] = useState("");
  const groupId = useId();
  const messageId = useId();

  const close = (next: boolean) => {
    if (!next) {
      setReason(null);
      setMessage("");
    }
    onOpenChange(next);
  };

  const confirm = async () => {
    if (!reason || pending) return;
    if (await onConfirm(reason, withMessage ? message.trim() || null : null)) close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md" data-no-swipe>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div role="radiogroup" aria-labelledby={groupId} className="grid gap-2">
            <span id={groupId} className="text-sm font-medium">
              Raison
            </span>
            <div className="flex flex-wrap gap-2">
              {reasons.map((r) => {
                const on = reason === r;
                return (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setReason(r)}
                    className={cn(
                      "h-9 rounded-full border px-3.5 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                      on && "border-primary bg-primary/10 font-medium text-primary hover:bg-primary/15",
                    )}
                  >
                    {labels[r]}
                  </button>
                );
              })}
            </div>
          </div>
          {withMessage && (
            <div className="grid gap-2">
              <Label htmlFor={messageId}>Message (facultatif)</Label>
              <Textarea
                id={messageId}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={REPORT_MESSAGE_MAX}
                rows={3}
                placeholder={messagePlaceholder}
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => close(false)} disabled={pending}>
            Annuler
          </Button>
          <Button variant={destructive ? "destructive" : "default"} disabled={!reason} loading={pending} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
