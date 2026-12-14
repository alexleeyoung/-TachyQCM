"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { PASSWORD_SETTINGS_PATH } from "@/lib/auth/password";
import { NOTIFICATION_SETTINGS_PATH } from "@/lib/notifications/rules";
import { PROFILE_SETTINGS_PATH } from "@/lib/profile/rules";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: PROFILE_SETTINGS_PATH, label: "Mon profil" },
  { href: PASSWORD_SETTINGS_PATH, label: "Mot de passe" },
  { href: NOTIFICATION_SETTINGS_PATH, label: "Notifications" },
];

/** Account pages (/settings/…). */
export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Paramètres" className="mb-6 flex gap-1 border-b">
      {ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
              active && "border-primary font-medium text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
