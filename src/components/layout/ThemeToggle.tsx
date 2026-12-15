"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** One click switches between Clair and Sombre (no "Système": the site is Clair by default). */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className={cn("rounded-xl text-muted-foreground hover:text-foreground", className)}
      aria-label="Changer le thème (clair / sombre)"
      title="Changer le thème"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Sun className="dark:hidden" />
      <Moon className="hidden dark:block" />
    </Button>
  );
}

/** Clair / Sombre, also used inside the staff user menu on phones. */
export function ThemeRadioItems() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <DropdownMenuRadioGroup value={resolvedTheme === "dark" ? "dark" : "light"} onValueChange={setTheme}>
      <DropdownMenuRadioItem value="light">
        <Sun /> Clair
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="dark">
        <Moon /> Sombre
      </DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  );
}
