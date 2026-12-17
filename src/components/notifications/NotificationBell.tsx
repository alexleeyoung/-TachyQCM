"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { listNotificationsAction, markNotificationsReadAction } from "@/actions/notifications";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { NotificationList, type NotificationLoad as Load } from "@/components/notifications/NotificationList";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/use-media-query";
import { UNREAD_EVENT } from "@/lib/auth/session";
import { badgeText } from "@/lib/notifications/rules";

/**
 * Bell of the student top bar (comments part 4), shown to every student since payment success
 * (subscription notifications, P8): unread count from the shell data, refreshed by
 * the session status tick (no polling of its own). Opening it loads the last 30; popover from
 * 768px, bottom sheet below.
 */
export function NotificationBell() {
  const { user } = useShellData();
  const desktop = useMediaQuery("(min-width: 768px)");
  const [unread, setUnread] = useState(user.unreadNotifications);
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ status: "idle" });

  useEffect(() => {
    const onUnread = (e: Event) => setUnread((e as CustomEvent<number>).detail);
    window.addEventListener(UNREAD_EVENT, onUnread);
    return () => window.removeEventListener(UNREAD_EVENT, onUnread);
  }, []);

  const fetchList = async () => {
    setLoad({ status: "loading" });
    const result = await listNotificationsAction();
    if (!result.success) return setLoad({ status: "error" });
    setUnread(result.data.unread);
    setLoad({ status: "ready", items: result.data.items, now: Date.now() });
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void fetchList();
  };

  const markItems = (ids: string[] | "all") => {
    if (load.status !== "ready") return;
    const before = load;
    const touched = load.items.filter((n) => !n.read && (ids === "all" || ids.includes(n.id))).length;
    if (touched === 0) return;
    setLoad({ ...load, items: load.items.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, read: true } : n)) });
    setUnread((u) => Math.max(0, u - touched));
    void markNotificationsReadAction(ids).then((result) => {
      if (result.success) return setUnread(result.data.unread);
      setLoad(before);
      toast.error(result.error);
    });
  };

  const label = unread > 0 ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications";
  const trigger = (
    <Button variant="ghost" size="icon-sm" className="relative rounded-xl text-muted-foreground hover:text-foreground" aria-label={label}>
      <Bell />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums"
        >
          {badgeText(unread)}
        </span>
      )}
    </Button>
  );
  const list = (
    <NotificationList
      load={load}
      unread={unread}
      showSettings={user.commentsEnabled}
      onRetry={() => void fetchList()}
      onOpenItem={(n) => {
        if (!n.read) markItems([n.id]);
        setOpen(false);
      }}
      onMarkAll={() => markItems("all")}
    />
  );

  if (desktop) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent align="end" className="w-96 p-0">
          {list}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      <span onClickCapture={() => onOpenChange(true)}>{trigger}</span>
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[88dvh]">
          <DrawerHeader className="sr-only">
            <DrawerTitle>Notifications</DrawerTitle>
            <DrawerDescription>Tes abonnements, et les votes et réponses sur tes commentaires.</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto pb-[env(safe-area-inset-bottom)]">{list}</div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
