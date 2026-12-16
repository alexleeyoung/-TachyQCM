"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { NAV_SECTIONS, isActivePath, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { SidebarNavSubmenu } from "./SidebarNavSubmenu";
import { SidebarOtherFaculties } from "./SidebarOtherFaculties";
import { SoonMenuItem } from "./SidebarSoon";

export function SidebarNav() {
  const { user } = useShellData();
  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.comments || user.commentsEnabled),
  }));
  const last = sections.length - 1;

  return sections.map((section, index) => (
    <SidebarGroup key={section.title ?? "top"} className={index === 0 ? "pt-4 pb-0" : "py-0 pt-2"}>
      {section.title && (
        <SidebarGroupLabel className="eyebrow px-3 text-sidebar-foreground/55">{section.title}</SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          <NavItems items={section.items} />
          {index === last && <SidebarOtherFaculties />}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

function NavItems({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { withYear } = useSelectedYear();
  const { setOpenMobile } = useSidebar();

  return (
    <>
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
    </>
  );
}
