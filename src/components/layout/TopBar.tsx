import { SidebarTrigger } from "@/components/ui/sidebar";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { UserMenu } from "@/components/layout/UserMenu";
import { ViewSwitcher } from "@/components/layout/ViewSwitcher";
import { YearSwitcher } from "@/components/layout/YearSwitcher";
import type { ViewSwitch } from "@/lib/view";

/** `viewSwitch` is only given for staff: students never receive the switcher. */
export function TopBar({ viewSwitch }: { viewSwitch?: ViewSwitch }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-border/60 bg-background/75 px-3 backdrop-blur-xl md:px-6">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      <Logo />
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        {viewSwitch && <ViewSwitcher {...viewSwitch} />}
        <YearSwitcher />
        <ThemeToggle />
        <UserMenu viewSwitch={viewSwitch} />
      </div>
    </header>
  );
}
