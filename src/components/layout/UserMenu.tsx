"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LayoutGrid, LogOut, Settings, UserRound } from "lucide-react";

import { signOutAction } from "@/actions/auth";
import { FacultyMenuItems } from "@/components/faculty/FacultySwitcher";
import { useFacultyMenu } from "@/components/faculty/use-faculty-menu";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { ThemeRadioItems } from "@/components/layout/ThemeToggle";
import { TrialMenuItem } from "@/components/trial/TrialChip";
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
import { clearTrialPopupKeys } from "@/lib/subscriptions/trial-popup";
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
  // Staff in the student shell: on phones the view switch and the theme live in this menu
  return (
    <UserMenuView user={user} viewSwitch={viewSwitch} changeFaculty phoneExtras={!!viewSwitch} topItems={<TrialMenuItem />} />
  );
}

/**
 * Students on phones (< 768px, where the top bar switcher is hidden): "Autres facultés" with the
 * "Ma faculté" / "Visiter" rows (cross-faculty part 2). Student shell only (reads the shell data).
 */
function PhoneFacultyMenu() {
  const { show } = useFacultyMenu();
  if (!show) return null;
  return (
    <div className="md:hidden">
      <DropdownMenuLabel className="text-xs font-semibold text-foreground">Autres facultés</DropdownMenuLabel>
      <FacultyMenuItems />
      <DropdownMenuSeparator />
    </div>
  );
}

interface UserMenuViewProps {
  user: MenuUser;
  viewSwitch?: ViewSwitch;
  /** Student shell: "Changer de faculté" → the picker. */
  changeFaculty?: boolean;
  /** Below 640px: theme choice in the menu and a dot on the avatar when the view badge is set. */
  phoneExtras?: boolean;
  /** Student shell: items above the faculty entries (the trial countdown on phones). */
  topItems?: ReactNode;
}

export function UserMenuView({ user, viewSwitch, changeFaculty = false, phoneExtras = false, topItems }: UserMenuViewProps) {
  const staff = isStaff(user.role);
  const target = viewSwitch ? switchTarget(viewSwitch) : null;
  const TargetIcon = target ? VIEW_META[target.view].icon : null;
  const dot = phoneExtras && !!target && target.badge > 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-full"
          aria-label={dot ? `Menu utilisateur, ${target!.badge} en attente` : "Menu utilisateur"}
        >
          <Avatar className="size-8 ring-2 ring-background">
            {user.image && <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback className={`text-xs font-semibold ${avatarColor(user.id)}`}>{initials(user.name)}</AvatarFallback>
          </Avatar>
          {dot && <span aria-hidden className="absolute top-1 right-1 size-2.5 rounded-full bg-primary ring-2 ring-background sm:hidden" />}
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
        {topItems}
        {changeFaculty && <PhoneFacultyMenu />}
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
        {phoneExtras && (
          <div className="sm:hidden">
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Thème</DropdownMenuLabel>
            <ThemeRadioItems />
          </div>
        )}
        <DropdownMenuSeparator />
        {/* Another account on this tab gets its own trial popup */}
        <form action={signOutAction} onSubmit={() => clearTrialPopupKeys(window.sessionStorage)}>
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
