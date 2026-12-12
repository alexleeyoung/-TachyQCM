"use client";

import { useState } from "react";
import { toast } from "sonner";

import { setNotificationKindAction } from "@/actions/notifications";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { KIND_SETTINGS, NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notifications/rules";

/** One switch per kind, saved at once (optimistic, put back when refused). */
export function NotificationSettings({ initial }: { initial: Record<NotificationKind, boolean> }) {
  const [on, setOn] = useState(initial);

  const change = async (kind: NotificationKind, value: boolean) => {
    setOn((s) => ({ ...s, [kind]: value }));
    const result = await setNotificationKindAction({ kind, on: value });
    if (!result.success) {
      setOn((s) => ({ ...s, [kind]: !value }));
      toast.error(result.error);
    }
  };

  return (
    <ul className="divide-y rounded-2xl border bg-card shadow-card">
      {NOTIFICATION_KINDS.map((kind) => {
        const id = `notif-${kind}`;
        return (
          <li key={kind} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="grid gap-0.5">
              <Label htmlFor={id} className="text-sm font-medium">
                {KIND_SETTINGS[kind].title}
              </Label>
              <p id={`${id}-desc`} className="text-xs text-muted-foreground text-pretty">
                {KIND_SETTINGS[kind].description}
              </p>
            </div>
            <Switch id={id} aria-describedby={`${id}-desc`} checked={on[kind]} onCheckedChange={(v) => void change(kind, v)} />
          </li>
        );
      })}
    </ul>
  );
}
