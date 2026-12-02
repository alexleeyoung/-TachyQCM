"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useLinkStatus } from "next/link";
import { useReportPending } from "@/components/shared/PendingProvider";
import { Spinner } from "@/components/shared/Spinner";
import { cn } from "@/lib/utils";

// Both indicators must be rendered inside a <Link>. They are always in the DOM
// and only toggle opacity, so the link never changes size. The spinner appears
// after PENDING_DELAY_MS (delay-150): prefetched, instant navigations show nothing.

const SHOW = "opacity-100 delay-150";
const HIDE = "opacity-0 delay-0";

/** Pending state of the enclosing link: sets aria-busy on it and reports it to the live region. */
function useLinkPending() {
  const { pending } = useLinkStatus();
  const ref = useRef<HTMLSpanElement>(null);
  useReportPending(pending);
  useEffect(() => {
    const link = ref.current?.closest("a");
    if (!link) return;
    if (pending) link.setAttribute("aria-busy", "true");
    else link.removeAttribute("aria-busy");
  }, [pending]);
  return { pending, ref };
}

/** Replaces the link's icon (passed as children) by a spinner while it navigates. */
export function LinkPendingIcon({ children, className }: { children: ReactNode; className?: string }) {
  const { pending, ref } = useLinkPending();
  return (
    <span ref={ref} className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      <span className={cn("inline-flex transition-opacity duration-150", pending ? "opacity-0 delay-150" : "delay-0")}>
        {children}
      </span>
      <Spinner className={cn("absolute inset-0 m-auto size-full transition-opacity duration-150", pending ? SHOW : HIDE)} />
    </span>
  );
}

/** For links without an icon: the label fades out and a spinner shows on top of it. */
export function LinkPendingLabel({ children }: { children: ReactNode }) {
  const { pending, ref } = useLinkPending();
  return (
    <span ref={ref} className="relative inline-flex items-center justify-center">
      <span className={cn("transition-opacity duration-150", pending ? "opacity-0 delay-150" : "delay-0")}>
        {children}
      </span>
      <Spinner className={cn("absolute inset-0 m-auto transition-opacity duration-150", pending ? SHOW : HIDE)} />
    </span>
  );
}
