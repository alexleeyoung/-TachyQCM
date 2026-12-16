"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { MAIN_NAV, isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { SidebarNavSubmenu } from "./SidebarNavSubmenu";
import { SidebarOtherFaculties } from "./SidebarOtherFaculties";
import { SoonMenuItem } from "./SidebarSoon";

export function SidebarNav() {
  const pathname = usePathname();
  const { withYear } = useSelectedYear();
  const { setOpenMobile } = useSidebar();
  const { user } = useShellData();
  const items = MAIN_NAV.filter((item) => !item.comments || user.commentsEnabled);

  return (
    <SidebarGroup className="pt-4">
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {items.map((item) => {
            if (item.soon) return <SoonMenuItem key={item.href} item={item} />;
            if (item.children) {
              return (
                <SidebarNavSubmenu
                  key={item.href}
                  item={item}
                  items={item.children}
                  pathname={pathname}
                  withYear={withYear}
                />
              );
            }
            const href = withYear(item.href);
            const active = isActivePath(pathname, href.split("?")[0]);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  tooltip={item.label}
                  className="h-10 rounded-xl px-3 text-sidebar-foreground/80 transition-colors duration-150 data-active:font-semibold"
                >
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenMobile(false)}
                  >
                    <LinkPendingIcon className="size-4">
                      <item.icon className={cn("size-4", item.iconClass)} />
                    </LinkPendingIcon>
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
          <SidebarOtherFaculties />
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
