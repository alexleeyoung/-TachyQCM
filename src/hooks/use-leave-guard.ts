"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { leavingTo } from "@/lib/leave-guard";

export interface LeaveGuard {
  /** Where the stopped click wanted to go (null = nothing to ask). */
  target: URL | null;
  saving: boolean;
  stay: () => void;
  leave: () => void;
  saveAndLeave: () => void;
}

/**
 * While `dirty`, a link click that leaves the page is stopped and `target` is set, so the page
 * can ask: save then go, go without saving, or stay. Reloading or closing the tab gets the
 * browser's own warning (its text can't be changed).
 */
export function useLeaveGuard(dirty: boolean, save: () => Promise<boolean>): LeaveGuard {
  const router = useRouter();
  const [target, setTarget] = useState<URL | null>(null);
  const [saving, setSaving] = useState(false);
  const latest = useRef({ dirty, save, leaving: false });

  useEffect(() => {
    latest.current.dirty = dirty;
    latest.current.save = save;
  });

  useEffect(() => {
    // Capture on the document runs before Next's <Link> handler, so stopping here keeps the page.
    const onClick = (e: MouseEvent) => {
      if (!latest.current.dirty || !(e.target instanceof Element)) return;
      const link = e.target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = leavingTo(
        {
          href: link.getAttribute("href"),
          target: link.getAttribute("target"),
          download: link.hasAttribute("download"),
          button: e.button,
          modified: e.metaKey || e.ctrlKey || e.shiftKey || e.altKey,
        },
        new URL(window.location.href),
      );
      if (!url) return;
      e.preventDefault();
      e.stopPropagation();
      setTarget(url);
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (latest.current.dirty && !latest.current.leaving) e.preventDefault();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  const go = (url: URL) => {
    latest.current.leaving = true;
    setTarget(null);
    if (url.origin === window.location.origin) router.push(url.pathname + url.search + url.hash);
    else window.location.assign(url.href);
  };

  return {
    target,
    saving,
    stay: () => setTarget(null),
    leave: () => target && go(target),
    saveAndLeave: () => {
      if (!target) return;
      setSaving(true);
      void latest.current.save().then((ok) => {
        setSaving(false);
        if (ok) go(target);
        else setTarget(null);
      });
    },
  };
}
