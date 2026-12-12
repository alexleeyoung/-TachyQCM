"use client";

import { ArrowLeft, Ban, CheckCheck, Eye, EyeOff, Flag, ThumbsUp, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { banCommenterAction, commentDetailAction, deleteCommentByStaffAction, hideCommentAction, keepCommentAction } from "@/actions/admin/comments";
import { CommentDetailSkeleton, CommentDetailView } from "@/components/admin/comments/CommentDetailView";
import { CommentStatusBadge } from "@/components/admin/comments/CommentStatusBadge";
import { CommentReasonDialog } from "@/components/comments/CommentReasonDialog";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import type { ActionResult } from "@/lib/admin/action-result";
import { nextAfterRemoval, stepIn } from "@/lib/admin/question-bank";
import {
  BAN_DURATIONS,
  BAN_LABELS,
  COMMENT_REASON_LABELS,
  mainCommentReason,
  moderationActions,
  moderationKeyAction,
  type BanDuration,
  type CommentReportReason,
  type CommentTab,
} from "@/lib/comments/moderation";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommentDetail, QueueItem, QueueList } from "@/types/comment-moderation";

interface CommentInboxProps {
  tab: CommentTab;
  list: QueueList;
  /** The detail of `initialId` (or of the first item), read with the page. */
  initialDetail: CommentDetail | null;
  initialId: string | null;
  /** Filters or search narrow the list. */
  filtered: boolean;
  now: number;
}

type Decision = "keep" | "hide" | "delete";

/** Elements where J / K / G / M are text, not shortcuts. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true'], [role='dialog']") !== null;
}

/** Does the comment leave this tab after the decision? */
function leavesTab(tab: CommentTab, decision: Decision): boolean {
  if (tab === "reported") return true;
  if (tab === "hidden") return decision !== "hide";
  if (tab === "all") return decision === "delete";
  return false;
}

const EMPTY: Record<CommentTab, { title: string; text: string }> = {
  reported: { title: "Aucun commentaire signalé", text: "Les commentaires signalés par les étudiants arriveront ici, les masqués d'abord." },
  hidden: { title: "Aucun commentaire masqué", text: "Les commentaires masqués par les signalements ou par l'équipe apparaîtront ici." },
  all: { title: "Aucun commentaire", text: "Les commentaires des étudiants sur les questions de cette faculté apparaîtront ici." },
  handled: { title: "Aucun commentaire traité", text: "Les commentaires gardés, masqués ou supprimés apparaîtront ici." },
};

/**
 * Comments of the faculty (list left, detail right; below 1024px the list, then one comment).
 * Garder (G) and Masquer (M) move to the next comment at once; refused → the comment comes
 * back. In the workspace (`/redaction`) the same inbox lists the comments of the sub admin's
 * own questions, without bans.
 */
export function CommentInbox({ tab, list, initialDetail, initialId, filtered, now }: CommentInboxProps) {
  const { slug: faculty, area } = useWorkPaths();
  const admin = area === "admin";
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const items = useMemo(() => list.items.filter((c) => !removed.has(c.id)), [list.items, removed]);
  const ids = useMemo(() => items.map((c) => c.id), [items]);
  const [currentId, setCurrentId] = useState<string | null>(() => (initialId && ids.includes(initialId) ? initialId : (ids[0] ?? null)));
  const [detailOnPhone, setDetailOnPhone] = useState(initialId !== null);
  const [details, setDetails] = useState<Record<string, CommentDetail>>(() => (initialDetail ? { [initialDetail.id]: initialDetail } : {}));
  const [failed, setFailed] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"hide" | "delete" | null>(null);
  const [, startTransition] = useTransition();
  const [banPending, startBan] = useTransition();

  const current = items.find((c) => c.id === currentId) ?? items[0] ?? null;
  const detail = current ? details[current.id] : undefined;

  // The selected comment's detail, read once per comment (read again after a decision that keeps it here)
  useEffect(() => {
    const id = current?.id;
    if (!id || details[id]) return;
    let cancelled = false;
    (async () => {
      const result = await commentDetailAction({ faculty, commentId: id }).catch(() => null);
      if (cancelled) return;
      if (result?.success) setDetails((all) => ({ ...all, [id]: result.data }));
      else setFailed(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [current?.id, details, faculty]);

  const forget = useCallback((id: string) => {
    setDetails((all) => {
      const rest = { ...all };
      delete rest[id];
      return rest;
    });
  }, []);

  const select = useCallback((id: string | null, openOnPhone = true) => {
    setCurrentId(id);
    setFailed(null);
    setDialog(null);
    if (openOnPhone) setDetailOnPhone(id !== null);
    // In the URL so a refresh (or a link from the audit log) reopens the same comment
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("id", id);
    else url.searchParams.delete("id");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  /** Leaves the tab at once when the decision moves it out (and comes back if refused); else reads its detail again. */
  const decide = useCallback(
    (item: QueueItem, decision: Decision, run: () => Promise<ActionResult<unknown>>, done: string) => {
      const leaves = leavesTab(tab, decision);
      if (leaves) {
        const next = nextAfterRemoval(ids, item.id);
        setRemoved((r) => new Set(r).add(item.id));
        select(next, next !== null);
      }
      startTransition(async () => {
        const result = await run();
        if (result.success) {
          if (!leaves) forget(item.id);
          return void toast.success(done);
        }
        toast.error(result.error);
        if (leaves) {
          setRemoved((r) => {
            const back = new Set(r);
            back.delete(item.id);
            return back;
          });
        }
      });
    },
    [forget, ids, select, tab],
  );

  const status = detail?.status ?? current?.status ?? "visible";
  const openAlerts = detail ? detail.alerts.filter((a) => a.status === "OPEN").length : (current?.reportCount ?? 0);
  const allowed = moderationActions(status, openAlerts);

  const keep = useCallback(() => {
    if (!current || !allowed.keep) return;
    decide(current, "keep", () => keepCommentAction({ faculty, commentId: current.id }), "Commentaire gardé : il est de nouveau visible.");
  }, [allowed.keep, current, decide, faculty]);

  const remove = useCallback(
    (kind: "hide" | "delete", reason: CommentReportReason) => {
      if (!current) return false;
      const run = kind === "hide" ? hideCommentAction : deleteCommentByStaffAction;
      setDialog(null);
      decide(current, kind, () => run({ faculty, commentId: current.id, reason }), kind === "hide" ? "Commentaire masqué." : "Commentaire supprimé.");
      return true;
    },
    [current, decide, faculty],
  );

  const ban = useCallback(
    (duration: BanDuration | null) => {
      if (!current) return;
      const id = current.id;
      startBan(async () => {
        const result = await banCommenterAction({ faculty, commentId: id, duration });
        if (!result.success) return void toast.error(result.error);
        forget(id);
        toast.success(duration ? `Auteur banni des commentaires (${BAN_LABELS[duration].toLowerCase()}).` : "Bannissement levé.");
      });
    },
    [current, faculty, forget],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const action = moderationKeyAction({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, typing: isTyping(event.target) });
      if (!action || !current) return;
      event.preventDefault();
      if (action === "next" || action === "previous") return select(stepIn(ids, current.id, action === "next" ? 1 : -1), false);
      if (!detail) return;
      if (action === "keep") keep();
      else if (allowed.hide) setDialog("hide");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allowed.hide, current, detail, ids, keep, select]);

  if (!current) {
    const empty = EMPTY[tab];
    return (
      <Card className="py-0">
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCheck aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{filtered ? "Aucun commentaire ne correspond aux filtres" : empty.title}</EmptyTitle>
            <EmptyDescription>{filtered ? "Retire un filtre pour voir les autres commentaires." : empty.text}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    );
  }

  const canBan = admin && detail !== undefined && !detail.author.staff;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground tabular-nums" aria-live="polite">
          {plural(items.length, "commentaire")}
          {list.total > list.items.length && ` (les ${list.items.length} premiers sur ${list.total})`}
        </p>
        <p className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Kbd>J</Kbd> / <Kbd>K</Kbd> suivant / précédent · <Kbd>G</Kbd> garder · <Kbd>M</Kbd> masquer
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        <QueueListView tab={tab} items={items} currentId={current.id} onSelect={(id) => select(id)} now={now} className={cn(detailOnPhone && "hidden lg:grid")} />

        <section aria-label="Commentaire" className={cn("grid min-w-0 gap-4", !detailOnPhone && "hidden lg:grid")}>
          <Button variant="ghost" size="sm" className="justify-self-start lg:hidden" onClick={() => setDetailOnPhone(false)}>
            <ArrowLeft /> Liste ({items.length})
          </Button>

          <Card className="sticky top-16 z-10 flex-row flex-wrap items-center gap-2 px-4 py-3">
            <Button variant="outline" disabled={!detail || !allowed.keep} onClick={keep}>
              <Eye /> Garder <Kbd className="hidden lg:inline-flex">G</Kbd>
            </Button>
            <Button variant="outline" disabled={!detail || !allowed.hide} onClick={() => setDialog("hide")}>
              <EyeOff /> Masquer… <Kbd className="hidden lg:inline-flex">M</Kbd>
            </Button>
            <Button variant="outline" className="text-destructive" disabled={!detail || !allowed.remove} onClick={() => setDialog("delete")}>
              <Trash2 /> Supprimer…
            </Button>
            {canBan && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="sm:ml-auto" loading={banPending}>
                    <Ban /> {detail.author.bannedUntil ? "Banni" : "Bannir des commentaires"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>{detail.author.bannedUntil ? "Changer le bannissement" : "Ne plus pouvoir commenter"}</DropdownMenuLabel>
                  {BAN_DURATIONS.map((d) => (
                    <DropdownMenuItem key={d} variant={d === "forever" ? "destructive" : "default"} onSelect={() => ban(d)}>
                      {BAN_LABELS[d]}
                    </DropdownMenuItem>
                  ))}
                  {detail.author.bannedUntil && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => ban(null)}>Lever le bannissement</DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </Card>

          {detail ? (
            <CommentDetailView detail={detail} now={now} />
          ) : failed === current.id ? (
            <p className="text-sm text-destructive">Impossible de charger ce commentaire. Recharge la page.</p>
          ) : (
            <CommentDetailSkeleton />
          )}
        </section>
      </div>

      <CommentReasonDialog
        open={dialog === "hide"}
        onOpenChange={(o) => setDialog(o ? "hide" : null)}
        title="Masquer ce commentaire"
        description={`Il ne sera plus visible des étudiants. Son auteur verra la raison.${openAlerts > 0 ? ` ${plural(openAlerts, "signalement")} seront acceptés.` : ""}`}
        confirmLabel="Masquer"
        destructive
        onConfirm={(reason) => remove("hide", reason)}
      />
      <CommentReasonDialog
        open={dialog === "delete"}
        onOpenChange={(o) => setDialog(o ? "delete" : null)}
        title="Supprimer ce commentaire"
        description="Il disparaîtra pour tout le monde. Son auteur verra la raison."
        confirmLabel="Supprimer"
        destructive
        onConfirm={(reason) => remove("delete", reason)}
      />
    </div>
  );
}

interface QueueListViewProps {
  tab: CommentTab;
  items: QueueItem[];
  currentId: string;
  onSelect: (id: string) => void;
  now: number;
  className?: string;
}

function QueueListView({ tab, items, currentId, onSelect, now, className }: QueueListViewProps) {
  return (
    <Card className={cn("gap-0 overflow-hidden py-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto", className)}>
      <ul aria-label="Commentaires" className="divide-y">
        {items.map((c) => {
          const active = c.id === currentId;
          const reason = mainCommentReason(c.reasons);
          const time = tab === "reported" ? c.oldestReportAt : tab === "all" ? c.createdAt : (c.handledAt ?? c.createdAt);
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => onSelect(c.id)}
                className={cn(
                  "grid w-full min-w-0 gap-1.5 px-3 py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted",
                  active && "bg-primary/8 shadow-[inset_3px_0_0_var(--color-primary)]",
                )}
              >
                <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate font-medium text-foreground">{c.authorName}</span>
                  {c.isReply && <span className="shrink-0 rounded-md bg-muted px-1.5 py-px text-[11px]">Réponse</span>}
                  {time && (
                    <span className="ml-auto shrink-0">
                      <RelativeTime iso={time} now={now} />
                    </span>
                  )}
                </span>
                <span className="line-clamp-2 text-xs break-words">{c.excerpt}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {c.status !== "visible" && <CommentStatusBadge status={c.status} />}
                  {c.reportCount > 0 && (
                    <Badge variant="outline" className="gap-1 border-wrong/40 text-wrong">
                      <Flag className="size-3" aria-hidden="true" /> {c.reportCount}
                      {reason && ` · ${COMMENT_REASON_LABELS[reason]}`}
                    </Badge>
                  )}
                  <span className="flex items-center gap-1 tabular-nums">
                    <ThumbsUp className="size-3" aria-hidden="true" /> {c.upCount}
                  </span>
                </span>
                <span className="truncate text-xs text-muted-foreground">{c.questionLabel}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
