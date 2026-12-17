"use client";

import { BarChart3, Eye, Pencil, Play, RotateCcw, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { DeleteSessionDialog, RenameSessionDialog, RestartSessionDialog } from "@/components/sessions/history/SessionDialogs";
import { LinkPendingIcon, LinkPendingLabel } from "@/components/shared/LinkPending";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { HISTORY_PATH, cardActions } from "@/lib/sessions/history";
import { cn } from "@/lib/utils";
import type { CardActions, HistorySession } from "@/types/session-history";

interface HistoryCardActionsProps {
  session: HistorySession;
  onRename: (name: string) => void;
  onDelete: () => void;
  /** On the statistics page itself: no "Statistiques" button, no top border. */
  onStatsPage?: boolean;
  /** Only the main button (exam sessions until their other buttons ship). */
  mainOnly?: boolean;
}

type Open = "restart" | "rename" | "delete" | null;

/** Reprendre · Statistiques · Nouvelle tentative · Renommer · Supprimer (no ⋮ menu). */
export function HistoryCardActions({ session, onRename, onDelete, onStatsPage, mainOnly }: HistoryCardActionsProps) {
  const [open, setOpen] = useState<Open>(null);
  const actions = cardActions(session);
  const quoted = `« ${session.name} »`;
  const onOpenChange = (next: boolean) => !next && setOpen(null);

  if (mainOnly) {
    return (
      <div className="flex items-center gap-1 border-t pt-3">
        <MainButton session={session} kind={actions.resume.kind} label={actions.resume.label} />
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1", !onStatsPage && "border-t pt-3")}>
      <MainButton session={session} kind={actions.resume.kind} label={actions.resume.label} />
      <div className="ml-auto flex items-center gap-0.5">
        {!onStatsPage && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className={ICON_CLASS} asChild>
                <FacultyLink href={`${HISTORY_PATH}/${session.id}`} aria-label={`Statistiques de ${quoted}`}>
                  <LinkPendingIcon>
                    <BarChart3 />
                  </LinkPendingIcon>
                </FacultyLink>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Statistiques</TooltipContent>
          </Tooltip>
        )}
        <IconAction
          label={actions.restart.enabled ? "Nouvelle tentative" : actions.restart.reason}
          ariaLabel={`Nouvelle tentative de ${quoted}${actions.restart.enabled ? "" : ` : ${actions.restart.reason}`}`}
          disabled={!actions.restart.enabled}
          onClick={() => setOpen("restart")}
        >
          <RotateCcw />
        </IconAction>
        <IconAction label="Renommer" ariaLabel={`Renommer ${quoted}`} onClick={() => setOpen("rename")}>
          <Pencil />
        </IconAction>
        <IconAction
          label="Supprimer"
          ariaLabel={`Supprimer ${quoted}`}
          className="hover:bg-danger-soft hover:text-danger focus-visible:bg-danger-soft focus-visible:text-danger"
          onClick={() => setOpen("delete")}
        >
          <Trash2 />
        </IconAction>
      </div>

      {actions.restart.enabled && <RestartSessionDialog session={session} open={open === "restart"} onOpenChange={onOpenChange} />}
      <RenameSessionDialog
        session={session}
        open={open === "rename"}
        onOpenChange={onOpenChange}
        onSave={(name) => {
          setOpen(null);
          onRename(name);
        }}
      />
      <DeleteSessionDialog
        session={session}
        open={open === "delete"}
        onOpenChange={onOpenChange}
        onConfirm={() => {
          setOpen(null);
          onDelete();
        }}
      />
    </div>
  );
}

interface IconActionProps {
  label: string;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}

const ICON_CLASS = "size-10 rounded-xl text-muted-foreground [&_svg]:size-[1.125rem]";

/** 40 × 40 icon button with a tooltip; a disabled one stays focusable so its reason can be read. */
function IconAction({ label, ariaLabel, disabled, className, onClick, children }: IconActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(ICON_CLASS, disabled ? "cursor-not-allowed opacity-50 hover:bg-transparent" : className)}
          aria-label={ariaLabel}
          aria-disabled={disabled || undefined}
          onClick={disabled ? undefined : onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Keeps its text and stays the filled primary button (R1); a locked session renews instead. */
function MainButton({ session, kind, label }: { session: HistorySession; kind: CardActions["resume"]["kind"]; label: string }) {
  const className = "h-10 rounded-xl px-4";
  if (kind === "renew") {
    return (
      <Button variant="outline" asChild className={className}>
        <FacultyLink href="/subscription">
          <LinkPendingLabel>{label}</LinkPendingLabel>
        </FacultyLink>
      </Button>
    );
  }
  const review = kind === "review";
  return (
    <Button asChild className={className}>
      <FacultyLink href={`/sessions/${session.id}`} aria-label={`${label} « ${session.name} »`}>
        <LinkPendingIcon>{review ? <Eye /> : <Play />}</LinkPendingIcon> {label}
      </FacultyLink>
    </Button>
  );
}
