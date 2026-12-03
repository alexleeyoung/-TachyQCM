"use client";

import { useEffect } from "react";

import type { WorkView } from "@/lib/view";

/**
 * Puts the work area's accent on <html> too, so content rendered in portals (menus,
 * the mobile drawer, toasts) uses it. The shell itself carries `data-view` from the
 * first paint; this only extends it.
 */
export function ViewAccent({ view }: { view: WorkView }) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.view = view;
    return () => {
      delete root.dataset.view;
    };
  }, [view]);
  return null;
}
