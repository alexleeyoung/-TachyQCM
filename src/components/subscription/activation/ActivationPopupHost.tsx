"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { dismissActivationsAction, pendingActivationsAction } from "@/actions/subscription-notifications";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { ActivationDialog } from "@/components/subscription/activation/ActivationDialog";
import { ACTIVATION_EVENT, UNREAD_EVENT } from "@/lib/auth/session";
import type { PendingActivations } from "@/types/activation";

/** A splash (intro or faculty travel) is on screen: the popup waits for it to close. */
function splashOnScreen(): boolean {
  return [...document.querySelectorAll(".splash-scene")].some((el) => el.getClientRects().length > 0);
}

const SPLASH_WAIT_MS = 400;

/**
 * Payment success: opens the success popup when an activation is waiting, on load (shell count)
 * or within a minute while the app is open (session tick, P10). Mounted in the student layout only,
 * so it never interrupts the player: a pending popup shows on the next student page.
 */
export function ActivationPopupHost() {
  const { user } = useShellData();
  const faculty = useFaculty();
  const [pending, setPending] = useState(user.pendingActivations);
  const [popup, setPopup] = useState<PendingActivations | null>(null);
  const [open, setOpen] = useState(false);
  // Ids already closed on this page: a tick arriving before the "seen" write never reopens them
  const closed = useRef(new Set<string>());
  const loading = useRef(false);

  useEffect(() => {
    const onActivation = (e: Event) => setPending((e as CustomEvent<number>).detail);
    window.addEventListener(ACTIVATION_EVENT, onActivation);
    return () => window.removeEventListener(ACTIVATION_EVENT, onActivation);
  }, []);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const result = await pendingActivationsAction();
      if (!result.success) return;
      const items = result.data.items.filter((a) => !closed.current.has(a.id));
      if (items.length === 0) return;
      setPopup({ items, total: result.data.total });
      setOpen(true);
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    if (pending <= 0 || open) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryOpen = () => {
      if (splashOnScreen()) {
        timer = setTimeout(tryOpen, SPLASH_WAIT_MS);
        return;
      }
      void load();
    };
    tryOpen();
    return () => clearTimeout(timer);
  }, [pending, open, load]);

  const close = () => {
    if (!popup) return;
    const ids = popup.items.map((a) => a.id);
    for (const id of ids) closed.current.add(id);
    setOpen(false);
    setPending(0);
    void dismissActivationsAction({ ids }).then((result) => {
      if (result.success) window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: result.data.unread }));
      // More than shown (P3): the next ones come with the next tick or page
    });
  };

  if (!popup) return null;
  return <ActivationDialog open={open} items={popup.items} total={popup.total} currentFacultySlug={faculty.slug} onClose={close} />;
}
