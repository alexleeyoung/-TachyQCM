import type { ReactNode } from "react";
import { cookies } from "next/headers";

import { PendingProvider } from "@/components/shared/PendingProvider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ViewAccent } from "@/components/work/ViewAccent";
import { WorkSidebar } from "@/components/work/WorkSidebar";
import { WorkTopBar } from "@/components/work/WorkTopBar";
import { LAST_PATH_COOKIE, VIEW_HOME, decodeLastPath, lastPathFor, workAreaFor, type ViewSwitch, type WorkView } from "@/lib/view";
import { getStaffFacultyIds, requirePermission, requireStaffUser } from "@/server/auth";
import { getAllFaculties } from "@/server/faculties";
import { getStaffCounts, staffBadge } from "@/server/staff";

const SIDEBAR_COOKIE = "work_sidebar_state";

/**
 * Shell of a staff work area (admin panel or question workspace). Checks access itself:
 * the proxy is only a convenience. Render inside <Suspense> (reads cookies and the session).
 */
export async function WorkShell({ area, children }: { area: WorkView; children: ReactNode }) {
  const [cookieStore, session] = await Promise.all([
    cookies(),
    requirePermission(area === "admin" ? "admin.access" : "editor.access"),
  ]);
  const [user, counts, allFaculties, staffFacultyIds] = await Promise.all([
    requireStaffUser(session.id),
    getStaffCounts(session.id, session.role),
    // The sidebar shows the faculty of the URL (cached list, hidden faculties included)
    getAllFaculties(),
    area === "editor" ? getStaffFacultyIds(session.id, session.role) : Promise.resolve([]),
  ]);
  // The workspace only knows the faculties this staff member works on (F4)
  const faculties = area === "admin" ? allFaculties : allFaculties.filter((f) => staffFacultyIds.includes(f.id));

  // Staff only reach this point, so workAreaFor is never null here
  const work = workAreaFor(user.role) ?? area;
  const viewSwitch: ViewSwitch = {
    current: area,
    work,
    studentHref: lastPathFor("student", decodeLastPath(cookieStore.get(LAST_PATH_COOKIE.student)?.value)),
    workHref: VIEW_HOME[work],
    badge: staffBadge(counts),
  };

  return (
    <PendingProvider>
      <SidebarProvider
        data-view={area}
        cookieName={SIDEBAR_COOKIE}
        defaultOpen={cookieStore.get(SIDEBAR_COOKIE)?.value !== "false"}
      >
        <ViewAccent view={area} />
        <div aria-hidden="true" data-print-hide className="fixed inset-x-0 top-0 z-50 h-0.5 bg-primary" />
        <WorkSidebar area={area} role={user.role} counts={counts} faculties={faculties} />
        <SidebarInset>
          <WorkTopBar area={area} user={user} viewSwitch={viewSwitch} />
          <main className="flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </PendingProvider>
  );
}
