"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { isActivePath, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface SidebarNavSubmenuProps {
  item: NavItem;
  items: NavItem[];
  pathname: string;
  withYear: (href: string) => string;
}

const BUTTON_CLASS =
  "h-10 rounded-xl px-3 text-sidebar-foreground/80 transition-colors duration-150 data-active:font-semibold";

export function SidebarNavSubmenu({ item, items, pathname, withYear }: SidebarNavSubmenuProps) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const pathOf = (href: string) => withYear(href).split("?")[0];
  const active = isActivePath(pathname, pathOf(item.href));

  // Collapsed to icons: a sub-list would be hidden, so open a menu beside the icon.
  if (state === "collapsed" && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton isActive={active} tooltip={item.label} className={BUTTON_CLASS}>
              <item.icon className={item.iconClass} />
              <span>{item.label}</span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" sideOffset={8} className="min-w-52 rounded-xl">
            <DropdownMenuLabel className="text-xs text-muted-foreground">{item.label}</DropdownMenuLabel>
            {items.map((child) => (
              <DropdownMenuItem key={child.href} asChild className="rounded-lg">
                <Link href={withYear(child.href)}>
                  <LinkPendingIcon className="size-4">
                    <child.icon className={cn("size-4", child.iconClass)} />
                  </LinkPendingIcon>
                  {child.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <Collapsible asChild defaultOpen={active} className="group/collapsible">
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton isActive={active} tooltip={item.label} className={BUTTON_CLASS}>
            <item.icon className={item.iconClass} />
            <span>{item.label}</span>
            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {items.map((child) => {
              const childActive = isActivePath(pathname, pathOf(child.href));
              return (
                <SidebarMenuSubItem key={child.href}>
                  <SidebarMenuSubButton asChild isActive={childActive} className="h-9 rounded-lg">
                    <Link
                      href={withYear(child.href)}
                      aria-current={childActive ? "page" : undefined}
                      onClick={() => setOpenMobile(false)}
                    >
                      <LinkPendingIcon className="size-4">
                        <child.icon className={cn("size-4", child.iconClass)} />
                      </LinkPendingIcon>
                      <span>{child.label}</span>
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}
