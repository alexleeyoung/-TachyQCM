"use client";

import Link from "next/link";
import { LayoutGrid, LogOut, Settings, UserRound } from "lucide-react";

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
import type { Role } from "@/lib/auth/roles";
import { ROLE_LABELS, isStaff } from "@/lib/auth/roles";
import { avatarColor } from "@/lib/avatar";
import { PICKER_PATH } from "@/lib/faculty/paths";
import { NOTIFICATION_SETTINGS_PATH } from "@/lib/notifications/rules";
import { PROFILE_SETTINGS_PATH } from "@/lib/profile/rules";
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
          <Link href={PROFILE_SETTINGS_PATH}>
            <UserRound /> Mon profil
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={NOTIFICATION_SETTINGS_PATH}>
            <Settings /> Paramètres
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
