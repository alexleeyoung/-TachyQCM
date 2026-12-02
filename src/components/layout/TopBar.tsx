import { SidebarTrigger } from "@/components/ui/sidebar";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { UserMenu } from "@/components/layout/UserMenu";
import { YearSwitcher } from "@/components/layout/YearSwitcher";

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur md:px-4">
      <SidebarTrigger />
      <Logo />
      <div className="ml-auto flex items-center gap-1.5">
        <YearSwitcher />
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}
