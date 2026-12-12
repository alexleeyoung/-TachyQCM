import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SessionWatch } from "@/components/auth/SessionWatch";
import { Logo } from "@/components/layout/Logo";
import { SettingsNav } from "@/components/profile/SettingsNav";
import { Button } from "@/components/ui/button";
import { CONTINUE_PATH } from "@/lib/faculty/paths";

// Account pages are private and global (outside any faculty, decision R4)
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-border/60 bg-background/75 px-4 backdrop-blur-xl md:px-6">
        <Logo />
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
          <Link href={CONTINUE_PATH}>
            <ArrowLeft aria-hidden="true" /> Retour à mon espace
          </Link>
        </Button>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 md:pt-10">
        <SettingsNav />
        {children}
      </main>
      <SessionWatch />
    </div>
  );
}
