import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { BottomNav } from "@/components/layout/BottomNav";
import { DashboardShellProvider } from "@/components/layout/DashboardShellProvider";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { PendingContent, PendingProvider } from "@/components/shared/PendingProvider";
import { TopBar } from "@/components/layout/TopBar";
import { requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { getDefaultFaculty } from "@/server/faculties";
import { LAST_PATH_COOKIE, VIEW_HOME, decodeLastPath, lastPathFor, workAreaFor, type ViewSwitch } from "@/lib/view";

const SIDEBAR_COOKIE = "sidebar_state";

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <StudentShell>{children}</StudentShell>
    </Suspense>
  );
}

// Reads the remembered collapsed/expanded state written by the shadcn sidebar and
// the session in parallel (both read cookies: per request), then the user's shell data.
async function StudentShell({ children }: { children: ReactNode }) {
  const [cookieStore, user] = await Promise.all([cookies(), requireUser()]);
  const defaultOpen = cookieStore.get(SIDEBAR_COOKIE)?.value !== "false";
  // TODO(faculty-2): the faculty comes from the URL
  const faculty = await getDefaultFaculty();
  const shell = await getShellData(user.id, faculty.id);
  const work = workAreaFor(user.role);
  const viewSwitch: ViewSwitch | undefined = work
    ? {
        current: "student",
        work,
        studentHref: VIEW_HOME.student,
        workHref: lastPathFor(work, decodeLastPath(cookieStore.get(LAST_PATH_COOKIE.work)?.value)),
        badge: shell.user.staffBadge,
      }
    : undefined;

  return (
    <DashboardShellProvider data={shell}>
      <PendingProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <AppSidebar />
          <SidebarInset>
            <TopBar viewSwitch={viewSwitch} />
            <PendingContent className="flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-10">
              {children}
            </PendingContent>
            <BottomNav />
          </SidebarInset>
        </SidebarProvider>
      </PendingProvider>
    </DashboardShellProvider>
  );
}
