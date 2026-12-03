import {
  ClipboardList,
  CreditCard,
  FilePenLine,
  FilePlus2,
  FileStack,
  Flag,
  FolderTree,
  House,
  KeyRound,
  ScrollText,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "@/lib/auth/devices";
import { can, type Permission } from "@/lib/permissions";
import type { WorkView } from "@/lib/view";

export type WorkBadge = "receipts" | "reports";

export interface WorkNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: Permission;
  /** false: the page doesn't exist yet, shown disabled with "Bientôt". */
  ready: boolean;
  badge?: WorkBadge;
}

export interface WorkNavSection {
  /** No title for the first section (home). */
  title?: string;
  items: WorkNavItem[];
}

export const ADMIN_NAV: WorkNavSection[] = [
  { items: [{ label: "Accueil", href: "/admin", icon: House, permission: "admin.access", ready: true }] },
  {
    title: "Contenu",
    items: [
      { label: "Structure", href: "/admin/structure", icon: FolderTree, permission: "structure.manage", ready: false },
      { label: "Examens", href: "/admin/exams", icon: FileStack, permission: "structure.manage", ready: false },
      { label: "Questions", href: "/admin/questions", icon: ClipboardList, permission: "question.editAny", ready: false },
      { label: "Import", href: "/admin/import", icon: Upload, permission: "question.import", ready: false },
    ],
  },
  {
    title: "Ventes",
    items: [
      { label: "Paiements", href: "/admin/payments", icon: CreditCard, permission: "payments.review", ready: true, badge: "receipts" },
      { label: "Codes", href: "/admin/codes", icon: KeyRound, permission: "codes.generate", ready: false },
    ],
  },
  {
    title: "Utilisateurs",
    items: [
      { label: "Utilisateurs", href: "/admin/users", icon: Users, permission: "users.manage", ready: false },
      { label: "Signalements", href: "/admin/reports", icon: Flag, permission: "reports.handleAny", ready: false, badge: "reports" },
      { label: "Journal d'audit", href: "/admin/audit", icon: ScrollText, permission: "audit.view", ready: false },
    ],
  },
];

export const EDITOR_NAV: WorkNavSection[] = [
  {
    items: [
      { label: "Accueil", href: "/redaction", icon: House, permission: "editor.access", ready: true },
      { label: "Mes questions", href: "/redaction/questions", icon: FilePenLine, permission: "question.editOwn", ready: false },
      { label: "Nouvelle question", href: "/redaction/questions/new", icon: FilePlus2, permission: "question.create", ready: false },
      { label: "Signalements", href: "/redaction/reports", icon: Flag, permission: "reports.handleOwn", ready: false, badge: "reports" },
    ],
  },
];

const NAV: Record<WorkView, WorkNavSection[]> = { admin: ADMIN_NAV, editor: EDITOR_NAV };

/** The area's nav, without the items (and then empty sections) this role can't use. */
export function workNavFor(area: WorkView, role: Role): WorkNavSection[] {
  return NAV[area]
    .map((section) => ({ ...section, items: section.items.filter((item) => can(role, item.permission)) }))
    .filter((section) => section.items.length > 0);
}

/** The home link is active only on the home page itself; other items on their sub-pages too. */
export function isWorkNavActive(pathname: string, href: string, homeHref: string): boolean {
  if (href === homeHref) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
