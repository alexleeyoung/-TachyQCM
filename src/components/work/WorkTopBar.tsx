import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { UserMenuView, type MenuUser } from "@/components/layout/UserMenu";
import { ViewSwitcher } from "@/components/layout/ViewSwitcher";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { VIEW_HOME, type ViewSwitch, type WorkView } from "@/lib/view";

export const MODE_LABEL: Record<WorkView, { full: string; short: string }> = {
  admin: { full: "Mode admin", short: "Admin" },
  editor: { full: "Gestion des questions", short: "Questions" },
};

interface WorkTopBarProps {
  area: WorkView;
  user: MenuUser;
  viewSwitch: ViewSwitch;
}

export function WorkTopBar({ area, user, viewSwitch }: WorkTopBarProps) {
  const mode = MODE_LABEL[area];
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-border/60 bg-background/75 px-3 backdrop-blur-xl md:px-6">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      <Logo href={VIEW_HOME[area]} />
      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-primary ring-1 ring-primary/20">
        <span className="sm:hidden">{mode.short}</span>
        <span className="hidden sm:inline">{mode.full}</span>
      </span>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <ViewSwitcher {...viewSwitch} />
        <ThemeToggle />
        <UserMenuView user={user} viewSwitch={viewSwitch} />
      </div>
    </header>
  );
}
