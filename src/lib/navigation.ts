import {
  BookOpen,
  ChartColumn,
  CreditCard,
  FileText,
  House,
  LayoutDashboard,
  ListChecks,
  MessageCircle,
  Star,
  UserRound,
  type LucideIcon,
} from "lucide-react";

// `href` is relative to the current faculty (`/dashboard` → `/alger/dashboard`, built by
// useSelectedYear().withYear), unless `global` (account pages, decision R4).
export interface NavItem {
  label: string;
  href: string;
  /** Account page outside any faculty. */
  global?: boolean;
  icon: LucideIcon;
  iconClass?: string;
  // When set, the item opens a sub-menu instead of navigating to `href`.
  children?: NavItem[];
  /** Shown only when comments are open to the user (comments part 4). */
  comments?: boolean;
}

export const NEW_SESSION_NAV: NavItem[] = [
  { label: "Session par QCM", href: "/sessions/new/qcm", icon: ListChecks, iconClass: "text-qcm" },
  { label: "Session par examen", href: "/sessions/new/exam", icon: FileText, iconClass: "text-qcs" },
];

export const MAIN_NAV: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard, iconClass: "text-qcm" },
  {
    label: "Mes sessions",
    href: "/sessions",
    icon: BookOpen,
    iconClass: "text-qcs",
    children: NEW_SESSION_NAV,
  },
  { label: "Favoris", href: "/favorites", icon: Star, iconClass: "text-qroc" },
  { label: "Mes commentaires", href: "/comments", icon: MessageCircle, iconClass: "text-qcm", comments: true },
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
  { label: "Profil", href: "/settings", icon: UserRound, global: true },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
