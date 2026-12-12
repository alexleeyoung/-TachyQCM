"use client";

import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { CommentComposer } from "@/components/sessions/player/comments/CommentComposer";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { isNewComment, needsFold } from "@/lib/comments/rules";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommentView } from "@/types/comments";

interface CommentItemProps {
  comment: CommentView;
  now: number;
  onVote: () => void;
  onEdit: (body: string) => Promise<boolean>;
  onDelete: () => Promise<void>;
}

/** One comment: picture and name like on social media, text, "▲ Utile", and Modifier / Supprimer on one's own. */
export function CommentItem({ comment: c, now, onVote, onEdit, onDelete }: CommentItemProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [unfolded, setUnfolded] = useState(false);
  const foldable = needsFold(c.body);

  return (
    <li className="flex gap-3 py-3">
      <Avatar className="size-9 shrink-0">
        {c.author.image && <AvatarImage src={c.author.image} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback className={cn("text-xs font-semibold", c.author.avatarClass)}>{c.author.initials}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex min-w-0 items-start gap-2">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
            <span className="truncate font-semibold">{c.author.name}</span>
            {c.mine && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                Toi
              </Badge>
            )}
            {c.author.level && <span className="text-xs text-muted-foreground">· {c.author.level}</span>}
            <span className="text-xs text-muted-foreground">
              · <time dateTime={c.createdAt}>{formatRelative(c.createdAt, now)}</time>
              {c.editedAt && " · modifié"}
            </span>
            {isNewComment(c.createdAt, c.upCount, now) && (
              <Badge variant="outline" className="h-5 border-primary/40 px-1.5 text-[11px] text-primary">
                Nouveau
              </Badge>
            )}
          </p>
          {c.mine && !editing && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="-mt-1 size-8 shrink-0" aria-label="Actions de ton commentaire">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil /> Modifier
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Supprimer
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {editing ? (
          <CommentComposer
            initial={c.body}
            submitLabel="Enregistrer"
            pending={saving}
            autoFocus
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
            <div>
              <UpvoteButton count={c.upCount} voted={c.votedByMe} own={c.mine} onToggle={onVote} />
            </div>
          </>
        )}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ton commentaire ?</AlertDialogTitle>
            <AlertDialogDescription>Il disparaîtra pour tout le monde, avec ses votes.</AlertDialogDescription>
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
    </li>
  );
}
