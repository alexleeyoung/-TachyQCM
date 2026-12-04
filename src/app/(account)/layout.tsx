import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { CONTINUE_PATH } from "@/lib/faculty/paths";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Account pages (devices, later profile): global, outside any faculty (decision R4). */
export default function AccountLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-border/60 bg-background/75 px-3 backdrop-blur-xl md:px-6">
        <Logo />
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Button asChild variant="ghost" size="sm" className="rounded-xl">
            <Link href={CONTINUE_PATH}>
              <ArrowLeft /> Retour à mon espace
            </Link>
          </Button>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
