import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarMenuSubButton, SidebarMenuSubItem } from "@/components/ui/sidebar";
import type { NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const SOON_BADGE =
  "rounded-md bg-muted px-1.5 text-[0.625rem] font-semibold tracking-wide text-muted-foreground uppercase";

/** A top-level item whose page doesn't exist yet: dimmed, not a link, "Bientôt". */
export function SoonMenuItem({ item }: { item: NavItem }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-disabled="true"
        tooltip={`${item.label} · Bientôt`}
        className="h-10 cursor-not-allowed rounded-xl px-3 text-sidebar-foreground/80 opacity-55 hover:bg-transparent hover:text-sidebar-foreground/80 active:bg-transparent"
      >
        <item.icon className="size-4" />
        <span>{item.label}</span>
        <span className="sr-only"> (bientôt disponible)</span>
      </SidebarMenuButton>
      <SidebarMenuBadge className={SOON_BADGE} aria-hidden="true">
        Bientôt
      </SidebarMenuBadge>
    </SidebarMenuItem>
  );
}

/** The same inside an open sub-list. */
export function SoonSubItem({ item, parentLabel }: { item: NavItem; parentLabel: string }) {
  return (
    <SidebarMenuSubItem>
      {/* The sub-list is indented: "Bientôt" goes under the label so the label stays whole */}
      <SidebarMenuSubButton asChild className="h-auto cursor-not-allowed rounded-lg py-1.5 opacity-55 hover:bg-transparent active:bg-transparent">
        <span role="link" aria-disabled="true">
          <item.icon className="size-4" />
          <span className="grid leading-tight">
            <span>{item.label}</span>
            <span className="text-[0.625rem] font-semibold tracking-wide text-muted-foreground uppercase" aria-hidden="true">
              Bientôt
            </span>
          </span>
          <span className="sr-only"> ({parentLabel.toLowerCase()}, bientôt disponible)</span>
        </span>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
}

export function SoonBadge() {
  return (
    <span className={cn("ml-auto shrink-0", SOON_BADGE)} aria-hidden="true">
      Bientôt
    </span>
  );
}
