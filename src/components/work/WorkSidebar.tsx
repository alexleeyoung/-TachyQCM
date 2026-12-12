"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import type { Role } from "@/lib/auth/roles";
import { ADMIN_ROOT, adminFacultySlugOfPath, EDITOR_ROOT, editorFacultySlugOfPath } from "@/lib/faculty/paths";
import type { WorkView } from "@/lib/view";
import { isWorkNavActive, workNavFor, type WorkBadge, type WorkNavItem } from "@/lib/work-navigation";
import type { FacultyRef } from "@/types/faculty";

const ITEM_CLASS = "h-10 rounded-xl px-3 text-sidebar-foreground/80 transition-colors duration-150 data-active:font-semibold";

export type SidebarFaculty = FacultyRef & { isActive: boolean };

interface WorkSidebarProps {
  area: WorkView;
  role: Role;
  counts: Record<WorkBadge, number> & {
    /** Open reports per faculty slug (sub admins: their own questions); inside a faculty its badge counts only its own. */
    reportsByFaculty: Record<string, number>;
    /** Sub admins: their sent-back drafts per faculty slug ("Mes questions" of that faculty). */
    sentBackByFaculty: Record<string, number>;
    /** Admins: open content requests per faculty slug ("Équipe" of that faculty). */
    requestsByFaculty: Record<string, number>;
    /** Comments with open alerts per faculty slug (sub admins: their own questions). */
    commentsByFaculty: Record<string, number>;
  };
  /** The faculties of this area (admin: all; workspace: the assigned ones): the one of the URL heads the sidebar. */
  faculties: SidebarFaculty[];
}

/**
 * The work area's nav, filtered by role. Inside a faculty (`/admin/<slug>/…`,
 * `/redaction/<slug>/…`) the faculty block and its items come first, then (admin) the
 * global section. Items whose page doesn't exist yet are disabled ("Bientôt").
 */
export function WorkSidebar({ area, role, counts, faculties }: WorkSidebarProps) {
  const pathname = usePathname();
  const slug = area === "admin" ? adminFacultySlugOfPath(pathname) : editorFacultySlugOfPath(pathname);
  const faculty = slug ? faculties.find((f) => f.slug === slug) : undefined;
  const sections = workNavFor(area, role, faculty?.slug ?? null);
  // The workspace offers "Changer" only to someone working on several faculties
  const changeHref = area === "admin" ? ADMIN_ROOT : faculties.length > 1 ? EDITOR_ROOT : null;
  const badges: Record<WorkBadge, number> = {
    receipts: counts.receipts,
    reports: faculty ? (counts.reportsByFaculty[faculty.slug] ?? 0) : counts.reports,
    sentBack: faculty ? (counts.sentBackByFaculty[faculty.slug] ?? 0) : counts.sentBack,
    requests: faculty ? (counts.requestsByFaculty[faculty.slug] ?? 0) : counts.requests,
    comments: faculty ? (counts.commentsByFaculty[faculty.slug] ?? 0) : counts.comments,
  };

  return (
    <Sidebar collapsible="icon">
      {faculty && <FacultyBlock faculty={faculty} changeHref={changeHref} />}
      <SidebarContent className={faculty ? undefined : "pt-2"}>
        {sections.map((section, i) => (
          <SidebarGroup key={section.title ?? i} className={i === 0 && !section.title ? "pt-4" : undefined}>
            {section.title && <SidebarGroupLabel>{section.title}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    {item.ready ? (
                      <ReadyItem item={item} active={isWorkNavActive(pathname, item)} count={item.badge ? badges[item.badge] : 0} />
                    ) : (
                      <SoonItem item={item} />
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}

/** The faculty of the URL: emblem, name and "Changer" (back to the faculty cards). */
function FacultyBlock({ faculty, changeHref }: { faculty: SidebarFaculty; changeHref: string | null }) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarHeader data-faculty-color={faculty.color} className="border-b border-sidebar-border px-2 pt-4 pb-3">
      <div className="flex items-center gap-2.5 px-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <FacultyEmblem faculty={faculty} size="sm" />
        <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
          <p className="eyebrow">Faculté</p>
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
            {faculty.name}
            {!faculty.isActive && (
              <Badge variant="secondary" className="px-1.5 text-[0.625rem]">
                Masquée
              </Badge>
            )}
          </p>
        </div>
        {changeHref && (
          <Link
            href={changeHref}
            onClick={() => setOpenMobile(false)}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-sidebar-accent group-data-[collapsible=icon]:hidden"
          >
            Changer
          </Link>
        )}
      </div>
    </SidebarHeader>
  );
}

function ReadyItem({ item, active, count }: { item: WorkNavItem; active: boolean; count: number }) {
  const { setOpenMobile } = useSidebar();
  return (
    <>
      <SidebarMenuButton asChild isActive={active} tooltip={item.label} className={ITEM_CLASS}>
        <Link href={item.href} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)}>
          <LinkPendingIcon className="size-4">
            <item.icon className="size-4" />
          </LinkPendingIcon>
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {count > 0 && (
        <SidebarMenuBadge className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground">
          {count > 99 ? "99+" : count}
          <span className="sr-only"> en attente</span>
        </SidebarMenuBadge>
      )}
    </>
  );
}

function SoonItem({ item }: { item: WorkNavItem }) {
  return (
    <>
      <SidebarMenuButton
        aria-disabled="true"
        tooltip={`${item.label} · Bientôt`}
        className={`${ITEM_CLASS} cursor-not-allowed opacity-55 hover:bg-transparent hover:text-sidebar-foreground/80`}
      >
        <item.icon className="size-4" />
        <span>{item.label}</span>
        <span className="sr-only"> (bientôt disponible)</span>
      </SidebarMenuButton>
      <SidebarMenuBadge className="rounded-md bg-muted px-1.5 text-[0.625rem] font-semibold tracking-wide text-muted-foreground uppercase" aria-hidden="true">
        Bientôt
      </SidebarMenuBadge>
    </>
  );
}
