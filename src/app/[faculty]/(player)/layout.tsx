import type { Metadata } from "next";

import { SessionWatch } from "@/components/auth/SessionWatch";

// The player is private: never indexed
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Focused frame of the session player: no sidebar, no bottom nav (one question at a time).
export default function PlayerLayout({ children }: LayoutProps<"/[faculty]">) {
  return (
    <div className="min-h-svh bg-background">
      {children}
      <SessionWatch />
    </div>
  );
}
