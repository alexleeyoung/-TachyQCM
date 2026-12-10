"use client";

import { useEffect, useRef } from "react";

import { shortcutFor, type ShortcutAction } from "@/lib/sessions/shortcuts";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.closest("input, textarea, select")) return true;
  // Dialogs, menus and sheets keep their own keys
  return target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null;
}

/** Desktop keyboard shortcuts; inactive while typing or inside a dialog / menu. */
export function usePlayerShortcuts(onAction: (action: ShortcutAction) => void, caseRows = 0) {
  const handler = useRef(onAction);
  const rows = useRef(caseRows);
  useEffect(() => {
    handler.current = onAction;
    rows.current = caseRows;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || isTyping(e.target)) return;
      const action = shortcutFor(e, rows.current);
      if (!action) return;
      // Enter on a focused button already clicks it (but on an option it means "Valider")
      const onButton = e.target instanceof HTMLElement && e.target.closest("button, a") && !e.target.closest("[data-option]");
      if (action.type === "primary" && onButton) return;
      e.preventDefault();
      handler.current(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
