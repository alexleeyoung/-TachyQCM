import {
  BookOpen,
  ChartColumn,
  CreditCard,
  House,
  LayoutDashboard,
  Star,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  iconClass?: string;
}

export const MAIN_NAV: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard, iconClass: "text-qcm" },
  { label: "Mes sessions", href: "/sessions", icon: BookOpen, iconClass: "text-qcs" },
  { label: "Favoris", href: "/favorites", icon: Star, iconClass: "text-qroc" },
  { label: "Statistiques", href: "/statistics", icon: ChartColumn, iconClass: "text-correct" },
  { label: "Abonnement", href: "/subscription", icon: CreditCard, iconClass: "text-cas-clinique" },
];

// Colors cycled over the sidebar module icons.
export const MODULE_ICON_CLASSES = [
  "text-qcm",
  "text-qcs",
  "text-qroc",
  "text-cas-clinique",
  "text-correct",
];

export const BOTTOM_NAV: NavItem[] = [
  { label: "Accueil", href: "/dashboard", icon: House },
  { label: "Sessions", href: "/sessions", icon: BookOpen },
  { label: "Stats", href: "/statistics", icon: ChartColumn },
  { label: "Profil", href: "/settings", icon: UserRound },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
