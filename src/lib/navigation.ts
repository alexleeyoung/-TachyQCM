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
}

export const MAIN_NAV: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard },
  { label: "Mes sessions", href: "/sessions", icon: BookOpen },
  { label: "Favoris", href: "/favorites", icon: Star },
  { label: "Statistiques", href: "/statistics", icon: ChartColumn },
  { label: "Abonnement", href: "/subscription", icon: CreditCard },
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
