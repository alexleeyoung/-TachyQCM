import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

// Minimal admin frame until the full admin panel exists. Every page checks the role itself.
export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-8">
        <Logo />
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">Admin</span>
        <div className="ml-auto flex items-center gap-1">
          <Link href="/dashboard" className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" /> Retour à l&apos;app
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
