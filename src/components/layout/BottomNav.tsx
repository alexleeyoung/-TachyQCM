"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { BOTTOM_NAV, isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { withYear } = useSelectedYear();

  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border/60 bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="grid grid-cols-4">
        {BOTTOM_NAV.map((item) => {
          const href = item.global ? item.href : withYear(item.href);
          const active = isActivePath(pathname, href.split("?")[0]);
          return (
            <li key={item.href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  active && "font-semibold text-primary",
                )}
              >
                <LinkPendingIcon className="size-5">
                  <item.icon className="size-5" aria-hidden="true" />
                </LinkPendingIcon>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
