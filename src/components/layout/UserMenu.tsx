"use client";

import Link from "next/link";
import { LayoutGrid, LogOut, Settings, Smartphone } from "lucide-react";

import { signOutAction } from "@/actions/auth";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { VIEW_META, rememberLastPath, switchTarget } from "@/components/layout/ViewSwitcher";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Role } from "@/lib/auth/devices";
import { ROLE_LABELS, isStaff } from "@/lib/auth/roles";
import { PICKER_PATH } from "@/lib/faculty/paths";
import type { ViewSwitch } from "@/lib/view";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// Stable background per user: derived from the id, so it never changes between visits
const AVATAR_COLORS = [
  "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-pink-500/15 text-pink-700 dark:text-pink-300",
  "bg-teal-500/15 text-teal-700 dark:text-teal-300",
];

function avatarColor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export interface MenuUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
}

/** Student shell: the user comes from the shell data. */
export function UserMenu({ viewSwitch }: { viewSwitch?: ViewSwitch }) {
  const { user } = useShellData();
  return <UserMenuView user={user} viewSwitch={viewSwitch} changeFaculty />;
}

interface UserMenuViewProps {
  user: MenuUser;
  viewSwitch?: ViewSwitch;
  /** Student shell: "Changer de faculté" → the picker. */
  changeFaculty?: boolean;
}

export function UserMenuView({ user, viewSwitch, changeFaculty = false }: UserMenuViewProps) {
  const staff = isStaff(user.role);
  const target = viewSwitch ? switchTarget(viewSwitch) : null;
  const TargetIcon = target ? VIEW_META[target.view].icon : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Menu utilisateur">
          <Avatar className="size-8 ring-2 ring-background">
            {user.image && <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback className={`text-xs font-semibold ${avatarColor(user.id)}`}>{initials(user.name)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
            {staff && (
              <Badge variant="secondary" className="shrink-0">
                {ROLE_LABELS[user.role]}
              </Badge>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {changeFaculty && (
          <DropdownMenuItem asChild>
            <Link href={PICKER_PATH}>
              <LayoutGrid /> Changer de faculté
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Paramètres
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings/devices">
            <Smartphone /> Mes appareils
          </Link>
        </DropdownMenuItem>
        {viewSwitch && target && TargetIcon && (
          <DropdownMenuItem asChild>
            <Link href={target.href} onClick={() => rememberLastPath(viewSwitch.current)}>
              <TargetIcon /> {VIEW_META[target.view].menuLabel}
              {target.badge > 0 && (
                <Badge className="ml-auto" aria-label={`${target.badge} en attente`}>
                  {target.badge}
                </Badge>
              )}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem variant="destructive" asChild>
            <button type="submit" className="w-full">
              <LogOut /> Se déconnecter
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
