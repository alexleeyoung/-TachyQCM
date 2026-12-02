"use client";

import {
  createContext,
  startTransition,
  use,
  useCallback,
  useEffect,
  useId,
  useState,
  useTransition,
  type ReactNode,
  type TransitionStartFunction,
} from "react";
import { cn } from "@/lib/utils";

/** Waits shorter than this show no loader at all (no flicker on fast actions). */
export const PENDING_DELAY_MS = 150;

interface PendingContextValue {
  isPending: boolean;
  startTransition: TransitionStartFunction;
  report: (id: string, pending: boolean) => void;
}

// Outside the provider (e.g. the shell skeleton, rendered before the shell
// exists) nothing is announced and transitions run as plain transitions.
const PendingContext = createContext<PendingContextValue>({
  isPending: false,
  startTransition,
  report: () => {},
});

function usePendingContext(): PendingContextValue {
  return use(PendingContext);
}

/**
 * Shell-wide loading state: the year-switch transition, and one polite live
 * region announcing "Chargement…" while a navigation or a year switch waits.
 */
export function PendingProvider({ children }: { children: ReactNode }) {
  const [isPending, startTransition] = useTransition();
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set());

  const report = useCallback((id: string, pending: boolean) => {
    setWaiting((prev) => {
      if (prev.has(id) === pending) return prev;
      const next = new Set(prev);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  return (
    <PendingContext value={{ isPending, startTransition, report }}>
      {children}
      <PendingReporter pending={isPending} />
      <div role="status" aria-live="polite" className="sr-only">
        {waiting.size > 0 ? "Chargement…" : ""}
      </div>
    </PendingContext>
  );
}

/** Registers a wait with the live region, only once it has lasted PENDING_DELAY_MS. */
export function useReportPending(pending: boolean) {
  const { report } = usePendingContext();
  const id = useId();
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => report(id, true), PENDING_DELAY_MS);
    return () => {
      clearTimeout(timer);
      report(id, false);
    };
  }, [id, pending, report]);
}

function PendingReporter({ pending }: { pending: boolean }) {
  useReportPending(pending);
  return null;
}

/** Transition used for in-place updates such as switching year. */
export function usePendingTransition() {
  const { isPending, startTransition } = usePendingContext();
  return { isPending, startTransition };
}

/** Keeps the current page on screen, dimmed, while a transition is pending. */
export function PendingContent({ children, className }: { children: ReactNode; className?: string }) {
  const { isPending } = usePendingContext();
  return (
    <div
      aria-busy={isPending || undefined}
      className={cn(
        "transition-opacity duration-150",
        isPending ? "pointer-events-none opacity-60 delay-150" : "delay-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
