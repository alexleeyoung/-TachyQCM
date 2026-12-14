"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ACCOUNT_SETTINGS_PATH } from "@/lib/auth/delete-account";
import { PASSWORD_SETTINGS_PATH } from "@/lib/auth/password";
import { NOTIFICATION_SETTINGS_PATH } from "@/lib/notifications/rules";
import { PROFILE_SETTINGS_PATH } from "@/lib/profile/rules";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: PROFILE_SETTINGS_PATH, label: "Mon profil", short: "Profil" },
  { href: PASSWORD_SETTINGS_PATH, label: "Mot de passe" },
  { href: NOTIFICATION_SETTINGS_PATH, label: "Notifications" },
  { href: ACCOUNT_SETTINGS_PATH, label: "Compte" },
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
              "-mb-px border-b-2 border-transparent px-2 py-2 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground sm:px-3",
              active && "border-primary font-medium text-foreground",
            )}
          >
            {/* Four tabs fit at 375px without a horizontal scroll (owner request) */}
            {"short" in item ? (
              <>
                <span className="sm:hidden">{item.short}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </>
            ) : (
              item.label
            )}
          </Link>
        );
      })}
    </nav>
  );
}
