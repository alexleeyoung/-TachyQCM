"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { useMediaQuery } from "@/hooks/use-media-query";

// Comments of the player (comments part 1). Desktop: sections open inline, and the open / closed
// choice is kept on this device. Below 768px: one bottom sheet, for the question that asked for it.

const KEY = "tq_comments_open";
const EVENT = "tq-comments-open";

function readOpen(): boolean {
  return window.localStorage.getItem(KEY) === "1";
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

interface CommentsContextValue {
  sessionId: string;
  /** ≥ 768px: inline sections; below: a bottom sheet. */
  inline: boolean;
  /** Inline sections open (desktop preference). */
  expanded: boolean;
  setExpanded: (open: boolean) => void;
  /** Question whose sheet is open (phones). */
  sheetFor: string | null;
  setSheetFor: (questionId: string | null) => void;
  /** Keyboard shortcut / button: open or close the comments of a question. */
  toggle: (questionId: string) => void;
}

const CommentsContext = createContext<CommentsContextValue | null>(null);

export function CommentsProvider({ sessionId, children }: { sessionId: string; children: ReactNode }) {
  const inline = useMediaQuery("(min-width: 768px)");
  const expanded = useSyncExternalStore(subscribe, readOpen, () => false);
  const [sheetFor, setSheetFor] = useState<string | null>(null);

  const setExpanded = useCallback((open: boolean) => {
    window.localStorage.setItem(KEY, open ? "1" : "0");
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const toggle = useCallback(
    (questionId: string) => {
      if (inline) setExpanded(!readOpen());
      else setSheetFor((current) => (current === questionId ? null : questionId));
    },
    [inline, setExpanded],
  );

  const value = useMemo(
    () => ({ sessionId, inline, expanded, setExpanded, sheetFor, setSheetFor, toggle }),
    [sessionId, inline, expanded, setExpanded, sheetFor, toggle],
  );
  return <CommentsContext.Provider value={value}>{children}</CommentsContext.Provider>;
}

/** null outside the player (e.g. the admin student preview): no comments there. */
export function useComments(): CommentsContextValue | null {
  return useContext(CommentsContext);
}
