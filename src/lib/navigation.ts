import {
  BookOpen,
  ChartColumn,
  ClipboardCheck,
  CreditCard,
  FileText,
  History,
  House,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageCircle,
  Plus,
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
  /** Page not built yet: shown disabled with "Bientôt"; `href` is only a key, never a link. */
  soon?: boolean;
  /** Accessible name when the label alone is ambiguous ("Nouvelle session" in both menus). */
  ariaLabel?: string;
  /** Other pages (relative to the faculty) that also light the item, e.g. its sub-menu's pages. */
  activeOn?: string[];
}

export const QUESTION_SESSIONS_NAV: NavItem[] = [
  {
    label: "Nouvelle session",
    href: "/sessions/new/qcm",
    icon: Plus,
    iconClass: "text-qcm",
    ariaLabel: "Nouvelle session par questions",
  },
  {
    label: "Anciennes sessions",
    href: "/sessions/qcm",
    icon: History,
    iconClass: "text-qcm",
    ariaLabel: "Anciennes sessions par questions",
  },
];

export const EXAM_SESSIONS_NAV: NavItem[] = [
  {
    label: "Nouvelle session",
    href: "/sessions/new/exam",
    icon: Plus,
    iconClass: "text-qcs",
    ariaLabel: "Nouvelle session par examen",
  },
  {
    label: "Anciennes sessions",
    href: "/sessions/exam",
    icon: History,
    iconClass: "text-qcs",
    ariaLabel: "Anciennes sessions par examen",
  },
];

export interface NavSection {
  /** Small heading above the items; none for the top block. */
  title?: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [{ label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard, iconClass: "text-qcm" }],
  },
  {
    title: "Étude",
    items: [
      {
        label: "Sessions par questions",
        href: "/sessions/new/qcm",
        icon: ListChecks,
        iconClass: "text-qcm",
        children: QUESTION_SESSIONS_NAV,
        activeOn: ["/sessions/qcm"],
      },
      {
        label: "Sessions par examen",
        href: "/sessions/new/exam",
        icon: FileText,
        iconClass: "text-qcs",
        children: EXAM_SESSIONS_NAV,
        activeOn: ["/sessions/exam"],
      },
      { label: "Favoris", href: "/favorites", icon: Star, iconClass: "text-qroc" },
      { label: "Statistiques", href: "/statistics", icon: ChartColumn, iconClass: "text-correct" },
      // Pages not built yet stay last, so the working links sit together
      { label: "ECOS", href: "#ecos", icon: ClipboardCheck, soon: true },
      { label: "Flashcards", href: "#flashcards", icon: Layers, soon: true },
    ],
  },
  {
    title: "Autres",
    items: [
      { label: "Mes commentaires", href: "/comments", icon: MessageCircle, iconClass: "text-qcm", comments: true },
      { label: "Abonnement", href: "/subscription", icon: CreditCard, iconClass: "text-cas-clinique" },
    ],
  },
];

export const MAIN_NAV: NavItem[] = NAV_SECTIONS.flatMap((section) => section.items);

export const BOTTOM_NAV: NavItem[] = [
  { label: "Accueil", href: "/dashboard", icon: House },
  { label: "Sessions", href: "/sessions", icon: BookOpen },
  { label: "Stats", href: "/statistics", icon: ChartColumn },
  { label: "Profil", href: "/settings", icon: UserRound, global: true },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Whether a nav item is the current page: a "Bientôt" item never is. */
export function isNavItemActive(pathname: string, item: NavItem, pathOf: (href: string) => string): boolean {
  if (item.soon) return false;
  return [item.href, ...(item.activeOn ?? [])].some((href) => isActivePath(pathname, pathOf(href)));
}
