import {
  ClipboardList,
  CreditCard,
  FilePenLine,
  FileStack,
  Flag,
  FolderTree,
  House,
  KeyRound,
  Layers,
  MessagesSquare,
  Library,
  ScrollText,
  Upload,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "@/lib/auth/roles";
import { ADMIN_ROOT, adminFacultyPath, EDITOR_ROOT, editorFacultyPath } from "@/lib/faculty/paths";
import { can, type Permission } from "@/lib/permissions";
import type { WorkView } from "@/lib/view";

export type WorkBadge = "receipts" | "reports" | "sentBack" | "requests" | "comments";

export interface WorkNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: Permission;
  /** false: the page doesn't exist yet, shown disabled with "Bientôt". */
  ready: boolean;
  badge?: WorkBadge;
  /** Active on this exact page only (home pages), not on the pages below it. */
  exact?: boolean;
  /** Also active on these pages and the pages below them. */
  alsoActiveOn?: string[];
}

export interface WorkNavSection {
  /** No title for the first section (home). */
  title?: string;
  items: WorkNavItem[];
}

/** Decision A1: what lives inside a faculty (`/admin/<slug>/…`). */
function adminFacultyNav(slug: string): WorkNavSection[] {
  const path = (p: string) => adminFacultyPath(slug, p);
  return [
    { items: [{ label: "Accueil", href: path("/"), icon: House, permission: "admin.access", ready: true, exact: true }] },
    {
      title: "Contenu",
      items: [
        { label: "Structure", href: path("/structure"), icon: FolderTree, permission: "structure.manage", ready: true },
        { label: "Examens", href: path("/exams"), icon: FileStack, permission: "structure.manage", ready: true },
        { label: "Questions", href: path("/questions"), icon: ClipboardList, permission: "question.editAny", ready: true },
        { label: "Import", href: path("/import"), icon: Upload, permission: "question.import", ready: true },
      ],
    },
    {
      title: "Suivi",
      items: [
        { label: "Codes", href: path("/codes"), icon: KeyRound, permission: "codes.generate", ready: true },
        { label: "Signalements", href: path("/reports"), icon: Flag, permission: "reports.handleAny", ready: true, badge: "reports" },
        { label: "Commentaires", href: path("/comments"), icon: MessagesSquare, permission: "comments.moderate", ready: true, badge: "comments" },
        // Sub admins of the faculty: numbers, exam assignments and their requests
        { label: "Équipe", href: path("/team"), icon: UsersRound, permission: "structure.manage", ready: true, badge: "requests" },
      ],
    },
  ];
}

/** Decision A1: what every faculty shares (`/admin`, `/admin/faculties`, `/admin/payments`…). */
export const ADMIN_GLOBAL_NAV: WorkNavSection = {
  title: "Toutes les facultés",
  items: [
    {
      label: "Facultés",
      href: ADMIN_ROOT,
      icon: Library,
      permission: "admin.access",
      ready: true,
      exact: true,
      alsoActiveOn: [`${ADMIN_ROOT}/faculties`],
    },
    { label: "Niveaux", href: `${ADMIN_ROOT}/faculties?tab=levels`, icon: Layers, permission: "faculties.manage", ready: true },
    { label: "Paiements", href: `${ADMIN_ROOT}/payments`, icon: CreditCard, permission: "payments.review", ready: true, badge: "receipts" },
    { label: "Utilisateurs", href: `${ADMIN_ROOT}/users`, icon: Users, permission: "users.manage", ready: true },
    { label: "Journal d'audit", href: `${ADMIN_ROOT}/audit`, icon: ScrollText, permission: "audit.view", ready: true },
  ],
};

/** The question workspace of one faculty (`/redaction/<slug>/…`); on `/redaction` itself, only the cards. */
function editorNav(slug: string | null): WorkNavSection[] {
  if (!slug) {
    return [{ items: [{ label: "Mes facultés", href: EDITOR_ROOT, icon: Library, permission: "editor.access", ready: true, exact: true }] }];
  }
  const path = (p: string) => editorFacultyPath(slug, p);
  return [
    {
      items: [
        { label: "Accueil", href: path("/"), icon: House, permission: "editor.access", ready: true, exact: true },
        // A question always starts from an exam ("+ Question" on the exam page)
        { label: "Examens", href: path("/exams"), icon: FileStack, permission: "question.create", ready: true, alsoActiveOn: [path("/cases")] },
        { label: "Mes questions", href: path("/questions"), icon: FilePenLine, permission: "question.editOwn", ready: true, badge: "sentBack" },
        { label: "Import", href: path("/import"), icon: Upload, permission: "question.importOwn", ready: true },
        { label: "Signalements", href: path("/reports"), icon: Flag, permission: "reports.handleOwn", ready: true, badge: "reports" },
        { label: "Commentaires", href: path("/comments"), icon: MessagesSquare, permission: "comments.moderateOwn", ready: true, badge: "comments" },
      ],
    },
  ];
}

/**
 * The area's nav, without the items (and then empty sections) this role can't use.
 * Admin: the faculty's sections when inside one (`facultySlug`), then the global section.
 * Workspace: the faculty's items when inside one.
 */
export function workNavFor(area: WorkView, role: Role, facultySlug: string | null = null): WorkNavSection[] {
  const sections =
    area === "editor" ? editorNav(facultySlug) : [...(facultySlug ? adminFacultyNav(facultySlug) : []), ADMIN_GLOBAL_NAV];
  return sections
    .map((section) => ({ ...section, items: section.items.filter((item) => can(role, item.permission)) }))
    .filter((section) => section.items.length > 0);
}

const isUnder = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/**
 * Home items are active only on the page itself; others on their sub-pages too.
 * A link with a query (a tab such as `?tab=levels`) is never highlighted: the pathname
 * alone can't tell it from the page's other tabs.
 */
export function isWorkNavActive(pathname: string, item: Pick<WorkNavItem, "href" | "exact" | "alsoActiveOn">): boolean {
  if (item.alsoActiveOn?.some((href) => isUnder(pathname, href))) return true;
  if (item.href.includes("?")) return false;
  return item.exact ? pathname === item.href : isUnder(pathname, item.href);
}
