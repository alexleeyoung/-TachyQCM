"use client";

import { ArrowRightLeft, BadgeCheck, BellOff, CheckCheck, Gift, ReceiptText, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelative } from "@/lib/format";
import { NOTIFICATION_SETTINGS_PATH } from "@/lib/notifications/rules";
import { cn } from "@/lib/utils";
import type { NotificationView } from "@/types/notifications";

export type NotificationLoad = { status: "idle" | "loading" | "error" } | { status: "ready"; items: NotificationView[]; now: number };

interface NotificationListProps {
  load: NotificationLoad;
  unread: number;
  /** The settings page only lists comment kinds: hidden while comments are closed. */
  showSettings: boolean;
  onRetry: () => void;
  onOpenItem: (n: NotificationView) => void;
  onMarkAll: () => void;
}

/** Tile of a notification without an actor picture: payment kinds get their own icon, team kinds the badge. */
const KIND_TILES: Partial<Record<NotificationView["kind"], { icon: LucideIcon; className: string }>> = {
  SUBSCRIPTION_ACTIVATED: { icon: BadgeCheck, className: "bg-success-soft text-success" },
  SUBSCRIPTION_GIFTED: { icon: Gift, className: "bg-success-soft text-success" },
  SUBSCRIPTION_TRANSFERRED: { icon: ArrowRightLeft, className: "bg-primary/10 text-primary" },
  RECEIPT_REJECTED: { icon: ReceiptText, className: "bg-danger-soft text-danger" },
};

function KindTile({ kind }: { kind: NotificationView["kind"] }) {
  const tile = KIND_TILES[kind] ?? { icon: BadgeCheck, className: "bg-primary/10 text-primary" };
  const Icon = tile.icon;
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", tile.className)} aria-hidden="true">
      <Icon className="size-4.5" />
    </span>
  );
}

function ItemSkeleton() {
  return (
    <div className="flex gap-3 px-4 py-3" aria-hidden="true">
      <Skeleton className="size-9 shrink-0 rounded-full" />
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-3.5 w-11/12" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
  );
}

/** The bell's content: header, the last notifications (newest first), settings link. */
export function NotificationList({ load, unread, showSettings, onRetry, onOpenItem, onMarkAll }: NotificationListProps) {
  const items = load.status === "ready" ? load.items : [];
  const severalFaculties = new Set(items.map((n) => n.facultyName)).size > 1;

  return (
    <div className="grid">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <p className="text-sm font-semibold">Notifications</p>
        <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" disabled={unread === 0 || load.status !== "ready"} onClick={onMarkAll}>
          <CheckCheck className="size-4" aria-hidden="true" /> Tout marquer comme lu
        </Button>
      </div>

      <div className="max-h-[min(28rem,70dvh)] overflow-y-auto" aria-busy={load.status === "loading"}>
        {(load.status === "loading" || load.status === "idle") && (
          <>
            <span className="sr-only">Chargement des notifications…</span>
            <ItemSkeleton />
            <ItemSkeleton />
            <ItemSkeleton />
          </>
        )}
        {load.status === "error" && (
          <div className="grid justify-items-start gap-2 p-4 text-sm">
            <p className="text-muted-foreground">Impossible de charger tes notifications.</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Réessayer
            </Button>
          </div>
        )}
        {load.status === "ready" && items.length === 0 && (
          <div className="grid justify-items-center gap-2 px-6 py-8 text-center">
            <BellOff className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground text-pretty">
              Rien pour l&apos;instant. Tes abonnements activés{showSettings ? " et les réponses à tes commentaires" : ""} apparaîtront ici.
            </p>
          </div>
        )}
        {load.status === "ready" && items.length > 0 && (
          <ul aria-label="Notifications" className="divide-y">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.href}
                  onClick={() => onOpenItem(n)}
                  className={cn(
                    "flex gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
                    !n.read && "bg-primary/5",
                  )}
                >
                  {n.actor ? (
                    <Avatar className="size-9 shrink-0">
                      {n.actor.image && <AvatarImage src={n.actor.image} alt="" referrerPolicy="no-referrer" />}
                      <AvatarFallback className={cn("text-xs font-semibold", n.actor.avatarClass)}>{n.actor.initials}</AvatarFallback>
                    </Avatar>
                  ) : (
                    <KindTile kind={n.kind} />
                  )}
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className={cn("text-sm text-pretty", !n.read && "font-medium")}>{n.text}</span>
                    {n.excerpt && <span className="line-clamp-2 text-xs text-muted-foreground">« {n.excerpt} »</span>}
                    <span className="text-xs text-muted-foreground">
                      <time dateTime={n.updatedAt}>{formatRelative(n.updatedAt, load.now)}</time>
                      {severalFaculties && ` · ${n.facultyName}`}
                    </span>
                  </span>
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Non lue" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {showSettings && (
        <div className="border-t px-2 py-1.5">
          <Button asChild variant="ghost" size="sm" className="h-8 w-full justify-start gap-2 text-xs text-muted-foreground">
            <Link href={NOTIFICATION_SETTINGS_PATH}>
              <Settings className="size-4" aria-hidden="true" /> Réglages des notifications
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
