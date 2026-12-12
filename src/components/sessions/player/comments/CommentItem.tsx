"use client";

import { Ellipsis, EyeOff, Flag, MessageSquareReply, Pencil, Pin, PinOff, ShieldAlert, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { CommentReasonDialog } from "@/components/comments/CommentReasonDialog";
import { CommentComposer } from "@/components/sessions/player/comments/CommentComposer";
import { BeforeCorrectionTag, PinnedTag, QuestionAuthorBadge, ReputationTag, TeamBadge } from "@/components/sessions/player/comments/CommentTags";
import { UpvoteButton } from "@/components/sessions/player/comments/UpvoteButton";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PENDING_TEXT, removedText, type CommentReportReason } from "@/lib/comments/moderation";
import { isNewComment, needsFold } from "@/lib/comments/rules";
import { DELETED_PLACEHOLDER } from "@/lib/comments/thread";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommentView } from "@/types/comments";

interface CommentItemProps {
  comment: CommentView;
  now: number;
  /** Staff who may moderate this question's comments: Masquer / Supprimer on others' comments. */
  canModerate: boolean;
  onVote: () => void;
  onEdit: (body: string) => Promise<boolean>;
  onDelete: () => Promise<void>;
  onReport: (reason: CommentReportReason, message: string | null) => Promise<boolean>;
  onModerate: (kind: "hide" | "delete", reason: CommentReportReason) => Promise<boolean>;
  /** "Répondre" (absent when replying isn't possible). */
  onReply?: () => void;
  /** Épingler / Désépingler (staff, top-level comments). */
  onPin?: () => void;
  /** A reply: smaller picture. */
  compact?: boolean;
  /** The replies, under the text. */
  children?: ReactNode;
}

type Dialog = "delete" | "report" | "hide" | "staffDelete" | null;

/** "Commentaire supprimé": gone, but its replies keep their place. */
function DeletedComment({ compact, children }: { compact: boolean; children?: ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <span className={cn("shrink-0 rounded-full bg-muted", compact ? "size-7" : "size-9")} aria-hidden="true" />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="pt-1.5 text-sm text-muted-foreground italic">{DELETED_PLACEHOLDER}</p>
        {children}
      </div>
    </div>
  );
}

/**
 * One comment or reply: picture and name like on social media, team / author badges, text,
 * "▲ Utile" and "Répondre", Modifier / Supprimer on one's own, Signaler on the others' (and
 * Masquer / Supprimer / Épingler for staff). Its author alone sees a hidden comment, with its state.
 */
export function CommentItem({ comment: c, now, canModerate, onVote, onEdit, onDelete, onReport, onModerate, onReply, onPin, compact = false, children }: CommentItemProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pending, setPending] = useState(false);
  const [unfolded, setUnfolded] = useState(false);
  if (c.status === "deleted") return <DeletedComment compact={compact}>{children}</DeletedComment>;

  const foldable = needsFold(c.body);
  const removed = c.status === "removed";
  // Removed by the team: kept as a record for its author, nothing more to do on it
  const hasMenu = !editing && !removed;
  const w = c.parentId
    ? { your: "ta réponse", this: "cette réponse", it: "Elle" }
    : { your: "ton commentaire", this: "ce commentaire", it: "Il" };

  const run = async (task: () => Promise<boolean>) => {
    setPending(true);
    const ok = await task();
    setPending(false);
    return ok;
  };

  return (
    <div className={cn("flex gap-3", compact ? "py-2.5" : "py-3", c.status !== "visible" && "opacity-80")}>
      <Avatar className={cn("shrink-0", compact ? "size-7" : "size-9")}>
        {c.author.image && <AvatarImage src={c.author.image} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback className={cn("font-semibold", compact ? "text-[10px]" : "text-xs", c.author.avatarClass)}>{c.author.initials}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-1.5">
        {c.pinned && <PinnedTag />}
        <div className="flex min-w-0 items-start gap-2">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
            <span className="truncate font-semibold">{c.author.name}</span>
            {c.mine && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                Toi
              </Badge>
            )}
            {c.badges.team && <TeamBadge />}
            {c.badges.questionAuthor && <QuestionAuthorBadge />}
            {!c.badges.team && c.author.level && <span className="text-xs text-muted-foreground">· {c.author.level}</span>}
            {!c.badges.team && c.reputation && <ReputationTag label={c.reputation} />}
            <span className="text-xs text-muted-foreground">
              · <time dateTime={c.createdAt}>{formatRelative(c.createdAt, now)}</time>
              {c.editedAt && " · modifié"}
            </span>
            {c.status === "visible" && isNewComment(c.createdAt, c.upCount, now) && (
              <Badge variant="outline" className="h-5 border-primary/40 px-1.5 text-[11px] text-primary">
                Nouveau
              </Badge>
            )}
          </p>
          {hasMenu && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="-mt-1 size-8 shrink-0" aria-label={c.mine ? `Actions de ${w.your}` : `Actions de ${w.this}`}>
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {c.mine ? (
                  <>
                    <DropdownMenuItem onSelect={() => setEditing(true)}>
                      <Pencil /> Modifier
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
                      <Trash2 /> Supprimer
                    </DropdownMenuItem>
                  </>
                ) : (
                  <DropdownMenuItem disabled={c.reportedByMe} onSelect={() => setDialog("report")}>
                    <Flag /> {c.reportedByMe ? "Déjà signalé" : "Signaler"}
                  </DropdownMenuItem>
                )}
                {onPin && c.status === "visible" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={onPin}>{c.pinned ? <><PinOff /> Désépingler</> : <><Pin /> Épingler</>}</DropdownMenuItem>
                  </>
                )}
                {canModerate && !c.mine && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setDialog("hide")}>
                      <EyeOff /> Masquer…
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => setDialog("staffDelete")}>
                      <Trash2 /> Supprimer…
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {c.beforeCorrection && <BeforeCorrectionTag changedAt={c.beforeCorrection} />}

        {c.status !== "visible" && (
          <p
            className={cn(
              "flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium",
              removed ? "bg-wrong/10 text-wrong" : "bg-amber-500/10 text-amber-800 dark:text-amber-300",
            )}
          >
            {removed ? <ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" /> : <EyeOff className="mt-px size-3.5 shrink-0" aria-hidden="true" />}
            {removed ? removedText(c.removedReason) : `${PENDING_TEXT} : les autres étudiants ne le voient plus pour l'instant.`}
          </p>
        )}

        {editing ? (
          <CommentComposer
            initial={c.body}
            submitLabel="Enregistrer"
            pending={saving}
            autoFocus
            ariaLabel={`Modifier ${w.your}`}
            onCancel={() => setEditing(false)}
            onSubmit={async (body) => {
              setSaving(true);
              const ok = await onEdit(body);
              setSaving(false);
              if (ok) setEditing(false);
              return ok;
            }}
          />
        ) : (
          <>
            <p className={cn("text-[15px] leading-relaxed break-words whitespace-pre-line text-pretty", foldable && !unfolded && "line-clamp-6")}>
              {c.body}
            </p>
            {foldable && (
              <button
                type="button"
                className="w-fit text-sm font-medium text-primary hover:underline"
                aria-expanded={unfolded}
                onClick={() => setUnfolded((v) => !v)}
              >
                {unfolded ? "Réduire" : "Lire la suite"}
              </button>
            )}
            {c.status === "visible" && (
              <div className="flex flex-wrap items-center gap-1">
                <UpvoteButton count={c.upCount} voted={c.votedByMe} own={c.mine} onToggle={onVote} />
                {onReply && (
                  <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-muted-foreground" onClick={onReply}>
                    <MessageSquareReply className="size-4" aria-hidden="true" />
                    Répondre
                  </Button>
                )}
              </div>
            )}
          </>
        )}
        {children}
      </div>

      <AlertDialog open={dialog === "delete"} onOpenChange={(o) => setDialog(o ? "delete" : null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {w.your} ?</AlertDialogTitle>
            <AlertDialogDescription>
              {c.replyCount > 0
                ? "Son texte sera remplacé par « Commentaire supprimé ». Les réponses resteront visibles."
                : `${w.it} disparaîtra pour tout le monde, avec ses votes.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                void onDelete();
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CommentReasonDialog
        open={dialog === "report"}
        onOpenChange={(o) => setDialog(o ? "report" : null)}
        title={`Signaler ${w.this}`}
        description="L'équipe le vérifiera. Un commentaire signalé par plusieurs étudiants est masqué en attendant."
        confirmLabel="Signaler"
        withMessage
        pending={pending}
        onConfirm={(reason, message) => run(() => onReport(reason, message))}
      />
      <CommentReasonDialog
        open={dialog === "hide"}
        onOpenChange={(o) => setDialog(o ? "hide" : null)}
        title={`Masquer ${w.this}`}
        description={`${w.it} ne sera plus visible des étudiants. Son auteur verra la raison.`}
        confirmLabel="Masquer"
        destructive
        pending={pending}
        onConfirm={(reason) => run(() => onModerate("hide", reason))}
      />
      <CommentReasonDialog
        open={dialog === "staffDelete"}
        onOpenChange={(o) => setDialog(o ? "staffDelete" : null)}
        title={`Supprimer ${w.this}`}
        description={`${w.it} disparaîtra pour tout le monde. Son auteur verra la raison.`}
        confirmLabel="Supprimer"
        destructive
        pending={pending}
        onConfirm={(reason) => run(() => onModerate("delete", reason))}
      />
    </div>
  );
}
