"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LinkPendingIcon } from "@/components/shared/LinkPending";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import type { Role } from "@/lib/auth/devices";
import { VIEW_HOME, type WorkView } from "@/lib/view";
import { isWorkNavActive, workNavFor, type WorkBadge, type WorkNavItem } from "@/lib/work-navigation";

const ITEM_CLASS = "h-10 rounded-xl px-3 text-sidebar-foreground/80 transition-colors duration-150 data-active:font-semibold";

interface WorkSidebarProps {
  area: WorkView;
  role: Role;
  counts: Record<WorkBadge, number>;
}

/** The work area's nav, filtered by role. Items whose page doesn't exist yet are disabled ("Bientôt"). */
export function WorkSidebar({ area, role, counts }: WorkSidebarProps) {
  const pathname = usePathname();
  const sections = workNavFor(area, role);

  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="pt-2">
        {sections.map((section, i) => (
          <SidebarGroup key={section.title ?? i} className={i === 0 ? "pt-4" : undefined}>
            {section.title && <SidebarGroupLabel>{section.title}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    {item.ready ? (
                      <ReadyItem item={item} active={isWorkNavActive(pathname, item.href, VIEW_HOME[area])} count={item.badge ? counts[item.badge] : 0} />
                    ) : (
                      <SoonItem item={item} />
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}

function ReadyItem({ item, active, count }: { item: WorkNavItem; active: boolean; count: number }) {
  const { setOpenMobile } = useSidebar();
  return (
    <>
      <SidebarMenuButton asChild isActive={active} tooltip={item.label} className={ITEM_CLASS}>
        <Link href={item.href} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)}>
          <LinkPendingIcon className="size-4">
            <item.icon className="size-4" />
          </LinkPendingIcon>
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {count > 0 && (
        <SidebarMenuBadge className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground">
          {count > 99 ? "99+" : count}
          <span className="sr-only"> en attente</span>
        </SidebarMenuBadge>
      )}
    </>
  );
}

function SoonItem({ item }: { item: WorkNavItem }) {
  return (
    <>
      <SidebarMenuButton
        aria-disabled="true"
        tooltip={`${item.label} · Bientôt`}
        className={`${ITEM_CLASS} cursor-not-allowed opacity-55 hover:bg-transparent hover:text-sidebar-foreground/80`}
      >
        <item.icon className="size-4" />
        <span>{item.label}</span>
        <span className="sr-only"> (bientôt disponible)</span>
      </SidebarMenuButton>
      <SidebarMenuBadge className="rounded-md bg-muted px-1.5 text-[0.625rem] font-semibold tracking-wide text-muted-foreground uppercase" aria-hidden="true">
        Bientôt
      </SidebarMenuBadge>
    </>
  );
}
